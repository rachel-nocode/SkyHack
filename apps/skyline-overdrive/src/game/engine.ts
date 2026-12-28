import * as THREE from 'three'
import { audio } from './audio'
import { idleLiveState, publishBooth } from './broadcast'
import {
  BASE_SPEED,
  BRAKE_SPEED,
  COUNTDOWN_SECONDS,
  LANE_CENTERS,
  NITRO_SPEED,
  RIVAL_COUNT,
  ROAD_WIDTH,
  ROUND_SECONDS,
} from './constants'
import { createDuskEnvironment, createSkyDome } from './hdri'
import { createMaterialLibrary, type MaterialLibrary } from './materials'
import { ParticleField, RainField } from './particles'
import { PostPipeline } from './postfx'
import { clamp, damp, rankForRun } from './ranks'
import { createBike, createCar, type BikeRig } from './vehicles'
import { createHighwayWorld, type HighwayWorld } from './world'
import type { EngineCallbacks, HudState, OverdriveDebug, Phase, RoundStats } from './types'

interface Rival {
  rig: BikeRig
  x: number
  z: number
  lane: number
  speed: number
  weave: number
  alive: boolean
  tumble: number
  windup: number
  cooldown: number
  color: string
}

interface Traffic {
  mesh: THREE.Group
  x: number
  z: number
  speed: number
  oncoming: boolean
  passed: boolean
}

const RIVAL_COLORS = ['#ff4d6d', '#ffb703', '#8cff6a', '#c77dff', '#ff7a3c', '#4cc9f0', '#f72585']

export class GameEngine {
  private canvas: HTMLCanvasElement
  private callbacks: EngineCallbacks
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private mats: MaterialLibrary
  private world: HighwayWorld
  private post: PostPipeline
  private envDispose: () => void
  private sky: THREE.Mesh
  private sun: THREE.DirectionalLight
  private player: BikeRig
  private rivals: Rival[] = []
  private traffic: Traffic[] = []
  private sparks: ParticleField
  private nitroFx: ParticleField
  private spray: ParticleField
  private rain: RainField
  private phase: Phase = 'attract'
  private countdownLeft = COUNTDOWN_SECONDS
  private lastCountdownShown = COUNTDOWN_SECONDS
  private timeLeft = ROUND_SECONDS
  private score = 0
  private kos = 0
  private nearMisses = 0
  private topSpeed = 0
  private nitro = 1
  private playerX = 0
  private playerZ = 0
  private speed = BASE_SPEED
  private lean = 0
  private bounce = 0
  private steerInput = 0
  private keys = new Set<string>()
  private mouseSteer = 0
  private boosting = false
  private braking = false
  private hitStop = 0
  private shake = 0
  private invuln = 0
  private crashTimer = 0
  private callout = ''
  private calloutTimer = 0
  private strikeReady = false
  private strikeSide: 'left' | 'right' | null = null
  private stats: RoundStats | null = null
  private raf = 0
  private running = false
  private lastTs = 0
  private elapsed = 0
  private lastHud = 0
  private lastLive = 0
  private destroyed = false
  private width = 1
  private height = 1

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas
    this.callbacks = callbacks
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.setClearColor('#0b1020', 1)

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 500)
    const env = createDuskEnvironment(this.renderer)
    this.envDispose = env.dispose
    this.scene.environment = env.envMap
    this.scene.fog = new THREE.FogExp2('#2a1c30', 0.0042)

    this.mats = createMaterialLibrary(env.envMap)
    this.world = createHighwayWorld(this.mats)
    this.scene.add(this.world.root)
    this.sky = createSkyDome()
    this.scene.add(this.sky)

    this.scene.add(new THREE.HemisphereLight('#9ec9ff', '#3a2418', 0.72))
    this.sun = new THREE.DirectionalLight('#ffb077', 1.35)
    this.sun.position.set(28, 22, -18)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.camera.near = 2
    this.sun.shadow.camera.far = 90
    this.sun.shadow.camera.left = -28
    this.sun.shadow.camera.right = 28
    this.sun.shadow.camera.top = 28
    this.sun.shadow.camera.bottom = -28
    this.sun.shadow.bias = -0.0008
    this.scene.add(this.sun, this.sun.target)

    const fill = new THREE.DirectionalLight('#6ecbff', 0.55)
    fill.position.set(-18, 10, 12)
    this.scene.add(fill)

    this.player = createBike(this.mats, '#1a4d73', '#00AEEF')
    this.player.root.scale.setScalar(1.18)
    this.scene.add(this.player.root)

    for (let i = 0; i < RIVAL_COUNT; i += 1) {
      const rig = createBike(this.mats, RIVAL_COLORS[i], '#f4f7fb')
      this.scene.add(rig.root)
      this.rivals.push({
        rig,
        x: LANE_CENTERS[i % 4],
        z: 9 + i * 6.5,
        lane: i % 4,
        speed: BASE_SPEED + 2 + (i % 3),
        weave: Math.random() * Math.PI * 2,
        alive: true,
        tumble: 0,
        windup: 0,
        cooldown: 1.5 + i * 0.2,
        color: RIVAL_COLORS[i],
      })
    }

    const carColors = ['#c0c6d0', '#2b2f38', '#8b1e3f', '#1f4e79', '#d9d3c5', '#3d4a3a']
    for (let i = 0; i < 10; i += 1) {
      const mesh = createCar(this.mats, carColors[i % carColors.length])
      this.scene.add(mesh)
      const oncoming = i % 2 === 0
      this.traffic.push({
        mesh,
        x: oncoming ? LANE_CENTERS[i % 2] : LANE_CENTERS[2 + (i % 2)],
        z: 48 + i * 24,
        speed: oncoming ? -28 : 26 + (i % 3) * 2,
        oncoming,
        passed: false,
      })
    }

    this.sparks = new ParticleField(180, '#ffb347', 0.18)
    this.nitroFx = new ParticleField(140, '#00AEEF', 0.16)
    this.spray = new ParticleField(120, '#d7e6f2', 0.12)
    this.rain = new RainField(800)
    this.scene.add(this.sparks.points, this.nitroFx.points, this.spray.points, this.rain.points)

    this.post = new PostPipeline(this.renderer, this.scene, this.camera, 1, 1)
    this.resize()
    this.bindDebug()
    this.resetRace(true)
  }

  start(): void {
    if (this.running || this.destroyed) return
    this.running = true
    this.lastTs = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  destroy(): void {
    this.destroyed = true
    this.running = false
    cancelAnimationFrame(this.raf)
    this.clearDebug()
    publishBooth({ type: 'idle', payload: idleLiveState() })
    this.post.dispose()
    this.world.dispose()
    this.mats.dispose()
    this.envDispose()
    this.sparks.dispose()
    this.nitroFx.dispose()
    this.spray.dispose()
    this.rain.dispose()
    this.renderer.dispose()
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    this.width = Math.max(1, rect.width)
    this.height = Math.max(1, rect.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    this.camera.updateProjectionMatrix()
    this.post.setSize(this.width * dpr, this.height * dpr)
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
  }

  setMouseSteer(normalized: number): void {
    this.mouseSteer = clamp(normalized, -1, 1)
  }

  beginRound(): void {
    if (this.phase === 'countdown' || this.phase === 'playing') return
    this.resetRace(false)
    this.phase = 'countdown'
    this.countdownLeft = COUNTDOWN_SECONDS
    this.lastCountdownShown = COUNTDOWN_SECONDS
    this.callbacks.onPhase('countdown', COUNTDOWN_SECONDS)
    audio.countdown(COUNTDOWN_SECONDS)
    this.emitHud(true)
  }

  skipCountdown(): void {
    if (this.phase !== 'countdown') return
    this.countdownLeft = 0
  }

  resetToAttract(): void {
    this.resetRace(true)
    this.phase = 'attract'
    this.stats = null
    this.callbacks.onPhase('attract')
    this.emitHud(true)
    publishBooth({ type: 'idle', payload: idleLiveState() })
  }

  requestStrike(side?: 'left' | 'right'): void {
    if (this.phase !== 'playing' || this.crashTimer > 0) return
    this.tryStrike(side)
  }

  getPhase(): Phase {
    return this.phase
  }

  getHud(): HudState {
    return this.snapshotHud()
  }

  getStats(): RoundStats | null {
    return this.stats
  }

  private tick = (ts: number): void => {
    if (!this.running) return
    try {
      let dt = (ts - this.lastTs) / 1000
      this.lastTs = ts
      if (dt > 0.05) dt = 0.05
      if (dt < 0) dt = 0
      this.elapsed += dt
      this.update(dt)
      this.render()
    } catch (error) {
      console.error('SKYLINE OVERDRIVE frame error', error)
    }
    if (this.running) this.raf = requestAnimationFrame(this.tick)
  }

  private update(dt: number): void {
    this.readControls()
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt
      if (this.calloutTimer <= 0) this.callout = ''
    }
    if (this.shake > 0) this.shake -= dt
    if (this.invuln > 0) this.invuln -= dt

    if (this.phase === 'attract') {
      this.speed = 28
      this.playerZ += this.speed * dt
      this.playerX = Math.sin(this.elapsed * 0.35) * 2.2
      this.player.root.position.set(this.playerX, 0, this.playerZ)
      this.player.wheels.forEach((wheel) => {
        wheel.rotation.x += this.speed * dt * 2.4
      })
      this.updateAttractPack(dt)
      this.updateWorld(dt, false)
      this.updateCameraAttract()
      audio.setEngine(0.35, false, false)
      return
    }

    if (this.phase === 'countdown') {
      this.countdownLeft -= dt
      const shown = Math.max(1, Math.ceil(this.countdownLeft))
      if (shown !== this.lastCountdownShown && this.countdownLeft > 0) {
        this.lastCountdownShown = shown
        this.callbacks.onPhase('countdown', shown)
        audio.countdown(shown)
      }
      this.updateCameraChase(dt, false)
      if (this.countdownLeft <= 0) {
        this.phase = 'playing'
        this.timeLeft = ROUND_SECONDS
        this.callbacks.onPhase('playing')
        audio.start()
      }
      return
    }

    if (this.phase !== 'playing') {
      this.updateCameraChase(dt, false)
      return
    }

    if (this.hitStop > 0) {
      this.hitStop -= dt
      this.emitHud()
      this.emitLive()
      return
    }

    this.timeLeft -= dt
    this.updatePlayer(dt)
    this.updateRivals(dt)
    this.updateTraffic(dt)
    this.updateWorld(dt, true)
    this.updateCameraChase(dt, true)
    this.score += dt * (18 + this.speed * 0.35)
    this.topSpeed = Math.max(this.topSpeed, this.speed * 2.23694)
    this.emitHud()
    this.emitLive()
    audio.setEngine(clamp(this.speed / NITRO_SPEED, 0.2, 1), this.boosting, true)

    if (this.timeLeft <= 0) this.finishRound()
  }

  private readControls(): void {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft')
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight')
    let steer = 0
    if (left) steer -= 1
    if (right) steer += 1
    if (Math.abs(this.mouseSteer) > 0.08) steer = this.mouseSteer
    this.steerInput = steer
    this.boosting = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    this.braking = this.keys.has('KeyS') || this.keys.has('ArrowDown')
  }

  private updatePlayer(dt: number): void {
    if (this.crashTimer > 0) {
      this.crashTimer -= dt
      this.speed = damp(this.speed, 18, 3, dt)
      this.player.root.rotation.z = Math.sin(this.elapsed * 18) * 0.6
    } else {
      this.player.root.rotation.z = 0
      const targetSpeed = this.boosting && this.nitro > 0.02 ? NITRO_SPEED : this.braking ? BRAKE_SPEED : BASE_SPEED
      this.speed = damp(this.speed, targetSpeed, this.boosting ? 3.8 : 1.8, dt)
      if (this.boosting && this.nitro > 0) {
        this.nitro = Math.max(0, this.nitro - dt * 0.28)
        this.nitroFx.emitTrail(this.playerX, 0.45, this.playerZ - 1.2, -this.speed)
      } else {
        this.nitro = Math.min(1, this.nitro + dt * 0.08)
      }
    }

    const maxX = ROAD_WIDTH / 2 - 1.1
    this.playerX = clamp(this.playerX + this.steerInput * (this.braking ? 11 : 8.5) * dt, -maxX, maxX)
    this.playerZ += this.speed * dt
    this.lean = damp(this.lean, -this.steerInput * 0.48, 8, dt)
    this.bounce = Math.sin(this.elapsed * 14) * 0.025 * (this.speed / BASE_SPEED)

    this.player.root.position.set(this.playerX, this.bounce, this.playerZ)
    this.player.lean.rotation.z = this.lean
    this.player.wheels.forEach((wheel) => {
      wheel.rotation.x += this.speed * dt * 2.4
    })
    const trail = this.player.nitroTrail.material as THREE.MeshBasicMaterial
    trail.opacity = this.boosting && this.nitro > 0 ? 0.7 : 0
    this.spray.emitTrail(this.playerX, 0.2, this.playerZ - 0.9, -this.speed * 0.2)

    this.updateStrikePrompt()
  }

  private updateRivals(dt: number): void {
    for (const rival of this.rivals) {
      if (!rival.alive) {
        rival.tumble += dt
        rival.rig.root.rotation.z += dt * 6
        rival.rig.root.position.y = Math.max(0, 0.8 - rival.tumble * 0.4)
        if (rival.tumble > 2.4) {
          rival.alive = true
          rival.tumble = 0
          rival.z = this.playerZ - 16 - Math.random() * 10
          rival.rig.root.rotation.z = 0
          rival.rig.root.position.y = 0
        }
        continue
      }
      rival.weave += dt
      rival.cooldown -= dt
      const targetLane = LANE_CENTERS[(rival.lane + (Math.sin(rival.weave * 0.6) > 0.4 ? 1 : 0) + 4) % 4]
      rival.x = damp(rival.x, targetLane, 1.6, dt)
      rival.z += rival.speed * dt
      if (rival.z < this.playerZ - 24) rival.z = this.playerZ + 20 + Math.random() * 30
      rival.rig.root.position.set(rival.x, 0, rival.z)
      rival.rig.lean.rotation.z = Math.sin(rival.weave) * 0.18
      rival.rig.wheels.forEach((wheel) => {
        wheel.rotation.x += rival.speed * dt * 2.2
      })

      const dx = rival.x - this.playerX
      const dz = rival.z - this.playerZ
      if (Math.abs(dx) < 2.1 && Math.abs(dz) < 3.2 && rival.cooldown <= 0 && this.crashTimer <= 0) {
        rival.windup = 0.55
        rival.cooldown = 2.8
        rival.rig.baton.visible = true
      }
      if (rival.windup > 0) {
        rival.windup -= dt
        rival.rig.baton.rotation.x = -1.2 + (0.55 - rival.windup) * 3
        if (rival.windup <= 0) {
          rival.rig.baton.visible = false
          if (Math.abs(dx) < 2.0 && Math.abs(dz) < 3.0 && this.invuln <= 0) {
            this.onPlayerHit()
          }
        }
      }
    }
  }

  private updateTraffic(dt: number): void {
    for (const car of this.traffic) {
      car.z += car.speed * dt
      if (car.oncoming) {
        if (car.z < this.playerZ - 20) {
          car.z = this.playerZ + 70 + Math.random() * 40
          car.passed = false
        }
      } else if (car.z < this.playerZ - 16) {
        car.z = this.playerZ + 50 + Math.random() * 40
        car.passed = false
      }
      car.mesh.position.set(car.x, 0, car.z)
      car.mesh.rotation.y = car.oncoming ? Math.PI : 0

      const dx = Math.abs(car.x - this.playerX)
      const dz = Math.abs(car.z - this.playerZ)
      if (dx < 1.7 && dz < 2.8 && this.invuln <= 0 && this.crashTimer <= 0) {
        this.onCrash()
      } else if (!car.passed && dx < 2.8 && dz < 3.4 && this.speed > 40) {
        car.passed = true
        this.nearMisses += 1
        this.score += 400
        this.nitro = Math.min(1, this.nitro + 0.12)
        this.flashCallout('NEAR MISS +400')
        audio.whoosh()
      }
    }
  }

  private updateStrikePrompt(): void {
    this.strikeReady = false
    this.strikeSide = null
    let best: Rival | null = null
    let bestDist = 99
    for (const rival of this.rivals) {
      if (!rival.alive) continue
      const dx = rival.x - this.playerX
      const dz = Math.abs(rival.z - this.playerZ)
      if (Math.abs(dx) < 2.3 && dz < 3.4 && Math.abs(dx) < bestDist) {
        best = rival
        bestDist = Math.abs(dx)
      }
    }
    if (best) {
      this.strikeReady = true
      this.strikeSide = best.x < this.playerX ? 'left' : 'right'
    }
  }

  private tryStrike(forced?: 'left' | 'right'): void {
    const side = forced ?? this.strikeSide
    if (!side) return
    let target: Rival | null = null
    let best = 99
    for (const rival of this.rivals) {
      if (!rival.alive) continue
      const dx = rival.x - this.playerX
      const dz = Math.abs(rival.z - this.playerZ)
      const onSide = side === 'left' ? dx < 0 : dx > 0
      if (onSide && Math.abs(dx) < 2.4 && dz < 3.6 && Math.abs(dx) < best) {
        target = rival
        best = Math.abs(dx)
      }
    }
    this.player.baton.visible = true
    window.setTimeout(() => {
      this.player.baton.visible = false
    }, 140)
    if (!target) return

    const parry = target.windup > 0
    target.alive = false
    target.tumble = 0
    target.windup = 0
    target.rig.baton.visible = false
    this.kos += 1
    const gained = parry ? 2500 : 1500
    this.score += gained
    this.nitro = Math.min(1, this.nitro + 0.35)
    this.hitStop = 0.05
    this.shake = 0.22
    this.sparks.burst(target.x, 0.9, target.z, 28, 7, 0.45)
    this.flashCallout(parry ? '+2,500 PARRY KO' : '+1,500 KO')
    audio.hit()
  }

  private onPlayerHit(): void {
    this.invuln = 1.6
    this.crashTimer = 0.9
    this.shake = 0.3
    this.speed *= 0.55
    this.sparks.burst(this.playerX, 0.8, this.playerZ, 22, 6, 0.4)
    this.flashCallout('HIT!')
    audio.crash()
  }

  private onCrash(): void {
    this.invuln = 1.8
    this.crashTimer = 1.0
    this.shake = 0.35
    this.speed *= 0.45
    this.sparks.burst(this.playerX, 0.7, this.playerZ, 26, 7, 0.45)
    this.flashCallout('RECOVER')
    audio.crash()
  }

  private updateAttractPack(dt: number): void {
    for (const rival of this.rivals) {
      rival.weave += dt
      rival.z += (this.speed + 1.4) * dt
      if (rival.z < this.playerZ + 8) rival.z = this.playerZ + 18 + Math.random() * 22
      rival.x = damp(rival.x, LANE_CENTERS[rival.lane], 1.4, dt)
      rival.rig.root.position.set(rival.x, 0, rival.z)
      rival.rig.lean.rotation.z = Math.sin(rival.weave) * 0.16
      rival.rig.wheels.forEach((wheel) => {
        wheel.rotation.x += this.speed * dt * 2.2
      })
    }
    for (const car of this.traffic) {
      car.z += car.speed * dt
      if (car.oncoming) {
        if (car.z < this.playerZ - 18) car.z = this.playerZ + 70 + Math.random() * 30
      } else if (car.z < this.playerZ - 14) {
        car.z = this.playerZ + 48 + Math.random() * 30
      }
      car.mesh.position.set(car.x, 0, car.z)
      car.mesh.rotation.y = car.oncoming ? Math.PI : 0
    }
  }

  private updateWorld(dt: number, racing: boolean): void {
    this.world.update(this.playerZ)
    this.sky.position.set(this.playerX, 0, this.playerZ)
    this.sun.position.set(this.playerX + 28, 22, this.playerZ - 18)
    this.sun.target.position.set(this.playerX, 0, this.playerZ + 8)
    this.sparks.update(dt)
    this.nitroFx.update(dt)
    this.spray.update(dt)
    this.rain.update(dt, this.playerZ, racing ? this.speed : 20)
  }

  private updateCameraChase(dt: number, racing: boolean): void {
    const fovTarget = racing && this.boosting ? 74 : 62
    this.camera.fov = damp(this.camera.fov, fovTarget, 4, dt)
    this.camera.updateProjectionMatrix()
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * 0.18 : 0
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * 0.12 : 0
    this.player.headlight.intensity = 8
    this.camera.position.set(this.playerX * 0.82 + shakeX, 1.28 + this.bounce + shakeY, this.playerZ - 4.7)
    this.camera.lookAt(this.playerX, 0.82, this.playerZ + 7.2)
    this.post.setSpeed(this.speed / NITRO_SPEED, this.boosting)
  }

  private updateCameraAttract(): void {
    this.camera.fov = 56
    this.camera.updateProjectionMatrix()
    const sway = Math.sin(this.elapsed * 0.35) * 0.55
    this.camera.position.set(this.playerX - 2.6 + sway, 2.15, this.playerZ - 7.4)
    this.camera.lookAt(this.playerX + 0.3, 1.15, this.playerZ + 14)
    this.post.setSpeed(0.08, false)
    this.player.root.position.set(this.playerX, 0, this.playerZ)
    this.player.lean.rotation.z = Math.sin(this.elapsed * 0.7) * 0.12
    this.player.headlight.intensity = 0
  }

  private render(): void {
    this.post.render()
  }

  private finishRound(): void {
    this.timeLeft = 0
    this.phase = 'ended'
    const position = this.currentPosition()
    this.stats = {
      score: Math.round(this.score),
      rank: rankForRun(this.score, position),
      position,
      kos: this.kos,
      nearMisses: this.nearMisses,
      topSpeedMph: this.topSpeed,
    }
    audio.end()
    this.callbacks.onPhase('ended')
    this.callbacks.onRoundEnd(this.stats)
    this.emitHud(true)
    publishBooth({
      type: 'live',
      payload: {
        playing: false,
        score: this.stats.score,
        position,
        speedMph: this.topSpeed,
        kos: this.kos,
        timeLeft: 0,
        tag: '',
        updatedAt: Date.now(),
      },
    })
  }

  private currentPosition(): number {
    let ahead = 0
    for (const rival of this.rivals) {
      if (rival.alive && rival.z > this.playerZ) ahead += 1
    }
    return clamp(ahead + 1, 1, 8)
  }

  private resetRace(attract: boolean): void {
    this.timeLeft = ROUND_SECONDS
    this.score = 0
    this.kos = 0
    this.nearMisses = 0
    this.topSpeed = 0
    this.nitro = 1
    this.playerX = 0
    this.playerZ = 0
    this.speed = attract ? 28 : BASE_SPEED
    this.lean = 0
    this.hitStop = 0
    this.shake = 0
    this.invuln = 0
    this.crashTimer = 0
    this.callout = ''
    this.stats = null
    this.player.root.position.set(0, 0, 0)
    this.player.root.rotation.set(0, 0, 0)
    this.rivals.forEach((rival, i) => {
      rival.alive = true
      rival.tumble = 0
      rival.windup = 0
      rival.x = LANE_CENTERS[i % 4]
      rival.z = (attract ? 22 : 9) + i * 6.5
      rival.rig.root.rotation.set(0, 0, 0)
      rival.rig.root.position.set(rival.x, 0, rival.z)
    })
    this.traffic.forEach((car, i) => {
      car.z = 52 + i * 22
      car.passed = false
      car.mesh.position.set(car.x, 0, car.z)
      car.mesh.rotation.y = car.oncoming ? Math.PI : 0
    })
  }

  private snapshotHud(): HudState {
    return {
      timeLeft: Math.max(0, this.timeLeft),
      score: Math.round(this.score),
      position: this.currentPosition(),
      speedMph: this.speed * 2.23694,
      rpm: clamp(this.speed / NITRO_SPEED, 0, 1),
      nitro: this.nitro,
      kos: this.kos,
      nearMisses: this.nearMisses,
      strikeReady: this.strikeReady,
      strikeSide: this.strikeSide,
      callout: this.callout,
      boosting: this.boosting && this.nitro > 0,
    }
  }

  private emitHud(force = false): void {
    const now = performance.now()
    if (!force && now - this.lastHud < 50) return
    this.lastHud = now
    this.callbacks.onHud(this.snapshotHud())
  }

  private emitLive(force = false): void {
    const now = performance.now()
    if (!force && now - this.lastLive < 100) return
    this.lastLive = now
    if (this.phase !== 'playing' && this.phase !== 'countdown') return
    publishBooth({
      type: 'live',
      payload: {
        playing: this.phase === 'playing',
        score: Math.round(this.score),
        position: this.currentPosition(),
        speedMph: this.speed * 2.23694,
        kos: this.kos,
        timeLeft: Math.max(0, this.timeLeft),
        tag: '',
        updatedAt: Date.now(),
      },
    })
  }

  private flashCallout(text: string): void {
    this.callout = text
    this.calloutTimer = 0.9
  }

  private bindDebug(): void {
    const debug: OverdriveDebug = {
      getPhase: () => this.phase,
      getHud: () => this.snapshotHud(),
      getStats: () => this.stats,
      beginRound: () => this.beginRound(),
      skipCountdown: () => this.skipCountdown(),
      setNitro: (on: boolean) => {
        if (on) this.keys.add('KeyW')
        else this.keys.delete('KeyW')
      },
      strike: (side) => this.requestStrike(side),
      steer: (value: number) => {
        this.mouseSteer = value
      },
      finishRound: () => {
        if (this.phase === 'playing') this.finishRound()
      },
      lineUpStrike: () => {
        if (this.phase !== 'playing') return
        const rival = this.rivals.find((entry) => entry.alive)
        if (!rival) return
        rival.x = this.playerX + 1.55
        rival.z = this.playerZ + 0.35
        rival.rig.root.position.set(rival.x, 0, rival.z)
        this.updateStrikePrompt()
      },
    }
    window.__SKYLINE_OVERDRIVE__ = debug
  }

  private clearDebug(): void {
    delete window.__SKYLINE_OVERDRIVE__
  }
}

declare global {
  interface Window {
    __SKYLINE_OVERDRIVE__?: OverdriveDebug
  }
}
