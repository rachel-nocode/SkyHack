import * as THREE from 'three'
import { clamp, clamp01, damp, lerp, smoothstep } from '../sim/math'
import { createFrame, curvatureAt, frameAt, ROAD_HALF_WIDTH, TUNNEL } from '../sim/track'
import { roadPoint, type RoadSpot } from './ribbon'

/** What the camera needs to know about whoever it is filming. */
export interface Subject {
  spot: RoadSpot
  speed: number
  drift: number
  lean: number
  boost: number
}

export type CameraMode = 'chase' | 'grid' | 'wreck' | 'finish' | 'side' | 'front' | 'sky' | 'kerb'

interface View {
  eye: RoadSpot
  look: RoadSpot
  fov: number
  roll: number
}

const createView = (): View => ({ eye: { s: 0, x: 0, h: 2 }, look: { s: 8, x: 0, h: 1 }, fov: 65, roll: 0 })

const WALL = ROAD_HALF_WIDTH - 0.35
/** Metres of the world above and below the rider that the trackside camera keeps in the picture. */
const KERB_FRAMING = 2.1
const frame = createFrame()
const target = new THREE.Vector3()
const upward = new THREE.Vector3()

/**
 * Films the race. Every shot is worked out in road space, so the camera follows bends,
 * hills and banking by itself and never ends up inside a wall.
 */
export class ChaseCamera {
  mode: CameraMode = 'chase'
  /** The point the road rushes out of, on screen from 0 to 1. */
  readonly focus = new THREE.Vector2(0.5, 0.55)
  /** Metres a second the camera itself is moving through the world. */
  readonly travel = new THREE.Vector3()

  private readonly camera: THREE.PerspectiveCamera
  private readonly view = createView()
  private readonly goal = createView()
  private readonly before = new THREE.Vector3()
  private trauma = 0
  private kick = 0
  private clock = 0
  private modeTime = 0
  private cutNext = true
  private lastS = 0
  private interest: { spot: RoadSpot; power: number; hold: number } | null = null
  private readonly kerb: RoadSpot = { s: 0, x: 7.6, h: 0.7 }

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera
  }

  /** 0.2 is a tap, 1 is a disaster. */
  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount)
  }

  /** Widens the lens for a moment, for sudden speed. */
  punch(degrees: number): void {
    this.kick = Math.max(this.kick, degrees)
  }

  /** Turns part of the way towards something worth seeing. The spot may keep moving. */
  watch(spot: RoadSpot, power: number, hold: number): void {
    this.interest = { spot, power, hold }
  }

  /** How far along the road the camera itself is. */
  get at(): number {
    return this.view.eye.s
  }

  switchTo(mode: CameraMode, cut: boolean): void {
    if (mode === this.mode && !cut) return
    this.mode = mode
    this.modeTime = 0
    this.cutNext ||= cut
    this.kerb.s = -1
  }

  /** `fight` is how far to the side the nearest rival is, with how much it matters from 0 to 1. */
  update(subject: Subject, fight: { x: number; power: number }, dt: number): void {
    this.clock += dt
    this.modeTime += dt
    this.trauma = Math.max(0, this.trauma - dt * 1.5)
    this.kick = damp(this.kick, 0, 3.2, dt)
    this.compose(subject, fight)
    this.lookAside(dt)
    this.ease(subject, dt)
    this.apply(dt)
  }

  private get portrait(): number {
    return clamp01((1.15 - this.camera.aspect) / 0.6)
  }

  private compose(subject: Subject, fight: { x: number; power: number }): void {
    const { goal, portrait } = this
    const { spot, speed, drift, lean, boost } = subject
    const rush = clamp01((speed - 28) / 52)
    goal.roll = 0
    const orbit = (angle: number, radius: number, height: number, lookHeight = 0.95) => {
      goal.eye.s = spot.s - Math.cos(angle) * radius
      goal.eye.x = spot.x + Math.sin(angle) * radius
      goal.eye.h = spot.h + height
      goal.look.s = spot.s
      goal.look.x = spot.x
      goal.look.h = spot.h + lookHeight
    }
    switch (this.mode) {
      case 'chase': {
        const bend = curvatureAt(spot.s + 20)
        const back = lerp(3.5, 3.95, rush) + boost * 0.75 + portrait * 1 + fight.power * 0.55
        goal.eye.s = spot.s - back
        goal.eye.x = spot.x * 0.92 - fight.x * fight.power * 0.16 - drift * 0.045
        goal.eye.h = 1.84 + portrait * 0.35 + spot.h * 0.86 - boost * 0.2 + fight.power * 0.1
        goal.look.s = spot.s + 9
        goal.look.x = spot.x * 0.94 + fight.x * fight.power * 0.24 + drift * 0.08 + clamp(bend * 160, -0.6, 0.6)
        goal.look.h = 1.16 + spot.h * 0.86 - portrait * 0.2
        goal.fov = 60 + rush * 10 + boost * 10
        goal.roll = lean * 0.2
        break
      }
      case 'grid': {
        // Sweeps from the front of the bike round to the riding position, landing on "go".
        const t = smoothstep(0.35, 2.9, this.modeTime)
        const angle = lerp(-2.62, 0, t)
        orbit(angle, lerp(3.3, 3.6, t) + portrait, lerp(0.75, 1.84, t), lerp(1.02, 1.15, t))
        // Only looks up the road once the bike is in front of it, so the bike never slips out of a tall screen.
        goal.look.s += (1 - smoothstep(0.02, 0.45, -angle)) * 8
        goal.fov = lerp(46, 60, t)
        break
      }
      case 'wreck':
        orbit(0.55 + this.modeTime * 0.42, 6.2 + portrait * 1.5, 2.3, 0.35)
        goal.fov = 62
        break
      case 'finish':
        orbit(2.5 + this.modeTime * 0.32, 4.4 + portrait * 1.6, 1.15 + Math.sin(this.modeTime * 0.5) * 0.3, 1.2)
        goal.fov = 56
        break
      case 'side':
        orbit(1.32 + Math.sin(this.modeTime * 0.7) * 0.22, 5 + portrait * 1.8, 1.15, 0.95)
        goal.fov = 58
        break
      case 'front':
        orbit(2.72 - this.modeTime * 0.05, 5 + portrait * 1.5, 0.85, 1)
        goal.fov = 54
        break
      case 'sky':
        orbit(0.3 - this.modeTime * 0.05, 13, 6.2, 0)
        goal.look.s += 12
        goal.fov = 62
        break
      case 'kerb':
        if (this.kerb.s < 0) {
          this.kerb.s = spot.s + speed * 1.5
          this.kerb.x = spot.x > 0 ? -7.6 : 7.6
        }
        Object.assign(goal.eye, this.kerb)
        Object.assign(goal.look, { s: spot.s, x: spot.x, h: spot.h + 0.8 })
        // A long lens that zooms out as the bike comes closer, like a camera crew at the trackside.
        goal.fov = clamp(2 * THREE.MathUtils.RAD2DEG * Math.atan(KERB_FRAMING / Math.hypot(spot.s - this.kerb.s, spot.x - this.kerb.x)), 8, 58)
        break
    }
    goal.fov += this.kick
    goal.eye.x = clamp(goal.eye.x, -WALL, WALL)
    goal.eye.h = Math.max(0.35, goal.eye.h)
    if (goal.eye.s > TUNNEL.from - 10 && goal.eye.s < TUNNEL.to + 10) goal.eye.h = Math.min(goal.eye.h, 5.6)
  }

  private lookAside(dt: number): void {
    const { interest, goal } = this
    if (!interest) return
    interest.hold -= dt
    if (interest.hold < -0.5) {
      this.interest = null
      return
    }
    const power = interest.power * smoothstep(-0.5, 0.05, interest.hold)
    const { spot } = interest
    goal.look.s = lerp(goal.look.s, clamp(spot.s, goal.eye.s + 3, goal.look.s + 14), power)
    goal.look.x = lerp(goal.look.x, clamp(spot.x, -WALL - 5, WALL + 5), power)
    goal.look.h = lerp(goal.look.h, clamp(spot.h + 0.6, -3, 5), power * 0.7)
    // Slides away from the crash, so both riders stay in the frame.
    goal.eye.x = clamp(goal.eye.x - Math.sign(spot.x - goal.eye.x) * power * 1.7, -WALL, WALL)
    goal.eye.s -= power * 1.8
    goal.fov += power * 5
  }

  /** Smooths towards the goal. Along the road it stays locked, or speed would drag the camera behind. */
  private ease(subject: Subject, dt: number): void {
    const { view, goal } = this
    // Distances along the road are kept relative to the rider before smoothing.
    const moved = subject.spot.s - this.lastS
    this.lastS = subject.spot.s
    if (this.cutNext) {
      this.cutNext = false
      Object.assign(view.eye, goal.eye)
      Object.assign(view.look, goal.look)
      view.fov = goal.fov
      view.roll = goal.roll
      roadPoint(view.eye.s, view.eye.x, view.eye.h, this.before)
      return
    }
    if (this.mode === 'kerb') {
      Object.assign(view.eye, goal.eye)
      Object.assign(view.look, goal.look)
      view.fov = goal.fov
      return
    }
    if (Math.abs(moved) < 30) {
      view.eye.s += moved
      view.look.s += moved
    }
    const settle = this.mode === 'chase' ? 7.5 : 3.6
    view.eye.s = damp(view.eye.s, goal.eye.s, settle, dt)
    view.look.s = damp(view.look.s, goal.look.s, settle, dt)
    view.eye.x = damp(view.eye.x, goal.eye.x, settle, dt)
    view.look.x = damp(view.look.x, goal.look.x, settle * 0.9, dt)
    // Follows jumps closely, but irons out small bumps.
    const climb = settle * (subject.spot.h > 0.4 ? 1.9 : 1)
    view.eye.h = damp(view.eye.h, goal.eye.h, climb, dt)
    view.look.h = damp(view.look.h, goal.look.h, climb * 1.1, dt)
    view.fov = damp(view.fov, goal.fov, 5, dt)
    view.roll = damp(view.roll, goal.roll, 6, dt)
  }

  private apply(dt: number): void {
    const { camera, view, trauma, clock } = this
    const { eye, look } = view
    const power = trauma * trauma
    const wave = (speed: number, phase: number) => Math.sin(clock * speed + phase) * 0.6 + Math.sin(clock * speed * 1.73 + phase * 2.1) * 0.4
    roadPoint(eye.s, eye.x + wave(31, 0.4) * power * 0.22, eye.h + wave(37, 1.9) * power * 0.2, camera.position)
    roadPoint(look.s, look.x + wave(27, 3.1) * power * 0.55, look.h + wave(33, 5.2) * power * 0.5, target)
    const { up, right } = frameAt(eye.s, frame)
    // Half of the road's banking, so the horizon still tilts a little in bends.
    const roll = view.roll + wave(23, 4.4) * power * 0.06
    upward.set(0, 1, 0).lerp(up as THREE.Vector3, 0.6).addScaledVector(right as THREE.Vector3, roll).normalize()
    camera.up.copy(upward)
    camera.lookAt(target)
    // Tall screens show less to the sides, so they open up the lens instead.
    const fov = clamp(view.fov * (1 + this.portrait * 0.22), 8, 104)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    if (dt > 0) this.travel.subVectors(camera.position, this.before).divideScalar(dt)
    if (this.travel.lengthSq() > 160 * 160) this.travel.set(0, 0, 0)
    this.before.copy(camera.position)
    this.findFocus()
  }

  /** The vanishing point is wherever the camera is heading. */
  private findFocus(): void {
    const { camera, focus, travel } = this
    if (travel.lengthSq() < 4) {
      focus.set(0.5, 0.5)
      return
    }
    target.copy(travel).normalize().multiplyScalar(500).add(camera.position)
    const ahead = upward.copy(target).applyMatrix4(camera.matrixWorldInverse).z < 0
    target.project(camera)
    const flip = ahead ? 1 : -1
    focus.set(clamp(target.x * flip * 0.5 + 0.5, -1.5, 2.5), clamp(target.y * flip * 0.5 + 0.5, -1.5, 2.5))
  }
}
