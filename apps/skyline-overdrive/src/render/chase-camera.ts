import * as THREE from 'three'
import { clamp, clamp01, damp, lerp, smoothstep } from '../sim/math'
import type { Side } from '../sim/rider'
import { createFrame } from '../sim/track'
import { fieldOfView, HANGS, layoutFor } from '../start-picture'
import { onScreen, roadPoint, type RoadSpot } from './ribbon'
import { TakedownShot, type Crash } from './takedown-shot'
import { createView, heightOver, mixView, Overtaking, WALL, type Solid, type View } from './view'

/** What the camera needs to know about whoever it is filming. */
export interface Subject {
  spot: RoadSpot
  speed: number
  drift: number
  lean: number
  boost: number
  /** 0 to 1, how deep they are in overdrive. */
  overdrive: number
}

/** Everything that decides the shot. */
export interface Scene {
  subject: Subject
  /** How far to the side the nearest rival is, with how much it matters from 0 to 1. */
  fight: { x: number; power: number }
  /** A takedown worth leaving the player for. */
  crash: Crash | null
  /** Everything on the road it has to stay out of. */
  solids: readonly Solid[]
}

export type CameraMode = 'title' | 'launch' | 'chase' | 'grid' | 'gate' | 'wreck' | 'finish' | 'arrive' | 'stroll' | 'side' | 'front' | 'sky' | 'kerb'

/** Shots that end in the riding position, from the front of the bike or from the start screen: when they set off and when they land, in seconds. */
const SWEEPS = { launch: [0, 1.25], grid: [0.35, 2.9], gate: [0.35, 1.3] } as const
const sweepOf = (mode: CameraMode): readonly [from: number, to: number] | undefined => (mode in SWEEPS ? SWEEPS[mode as keyof typeof SWEEPS] : undefined)

/** Shots that are exactly right in every single frame. Smoothing would only make them late. */
const EXACT: ReadonlySet<CameraMode> = new Set(['title', 'launch', 'kerb'])

/** How far the camera floats about on the start screen, in metres. */
const FLOATS = 0.012
/** Anything it looks at there is this many metres away. */
const FAR = 10
/** How much wider the lens opens on tall screens, which show less to the sides. */
const TALL_LENS = 0.22
/** Metres of the world above and below the rider that the trackside camera keeps in the picture. */
const KERB_FRAMING = 2.1
/** As high as the camera may fly under a roof. */
const INDOORS = 5.6
/** Nobody rides this many metres between two pictures. Whoever does is on another ride, so the camera cuts there instead of flying. */
const ELSEWHERE = 30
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
  /** Where the shot wants to be, where it has got to, and what ends up on screen. */
  private readonly goal = createView()
  private readonly view = createView()
  private readonly picture = createView()
  private readonly title = createView()
  private readonly overtaking = new Overtaking()
  private readonly takedown = new TakedownShot()
  private readonly before = new THREE.Vector3()
  private trauma = 0
  private kick = 0
  private clock = 0
  private modeTime = 0
  private cutNext = true
  private lastS = 0
  /** Which side of the rider this shot is taken from, and where the trackside camera stands. Picked when a shot starts. */
  private placed = false
  private flank: Side = 1
  private readonly kerb: RoadSpot = { s: 0, x: 0, h: 0.7 }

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

  /** How far along the road the camera itself is. */
  get at(): number {
    return this.picture.eye.s
  }

  /** True once a sweep has landed, and there is nothing left to do but ride. */
  get landed(): boolean {
    const sweep = sweepOf(this.mode)
    return sweep !== undefined && this.modeTime > sweep[1]
  }

  /** How much of the start screen's picture is left: all of it before the ride, and none once the camera has reached the riding position. */
  get close(): number {
    const { mode, modeTime } = this
    if (mode === 'title') return 1
    return mode === 'launch' ? 1 - smoothstep(...SWEEPS.launch, modeTime) : 0
  }

  switchTo(mode: CameraMode, cut: boolean): void {
    if (mode === this.mode && !cut) return
    this.mode = mode
    this.modeTime = 0
    this.cutNext ||= cut
    this.placed = false
  }

  update({ subject, fight, crash, solids }: Scene, dt: number): void {
    this.clock += dt
    this.modeTime += dt
    this.trauma = Math.max(0, this.trauma - dt * 1.5)
    this.kick = damp(this.kick, 0, 3.2, dt)
    if (!this.placed) this.place(subject)
    this.compose(subject, fight)
    this.ease(subject, dt)
    const { picture, mode } = this
    mixView(picture, this.view, 1)
    if (mode === 'chase') {
      this.overtaking.pass(picture.eye, subject.spot, solids, dt)
      // It swings back into place from there, or it would snap back once the vehicle is gone.
      this.view.eye.x = picture.eye.x
    } else if (!EXACT.has(mode)) picture.eye.h = heightOver(picture.eye, solids)
    this.takedown.blend(picture, mode === 'chase' ? crash : null, solids, this.camera.aspect)
    this.apply(subject.speed, dt)
  }

  /** Sets up on the side with the most road, so there is never a wall right behind the camera. */
  private place({ spot, speed }: Subject): void {
    this.placed = true
    this.flank = !sweepOf(this.mode) && spot.x > 0 ? -1 : 1
    this.kerb.s = spot.s + speed * 1.5
    this.kerb.x = this.flank * 7.6
  }

  private get portrait(): number {
    return clamp01((1.15 - this.camera.aspect) / 0.6)
  }

  /** Right behind the player, for as long as they ride. */
  private follow({ spot, speed, drift, lean, boost, overdrive }: Subject, fight: Scene['fight']): void {
    const { goal, portrait } = this
    const rush = clamp01((speed - 28) / 52)
    const bend = onScreen.track.curvatureAt(spot.s + 20)
    // In overdrive it moves in close and low, because the rider is the whole show.
    const back = lerp(3.5, 3.95, rush) + boost * 0.75 - overdrive * 0.9 + portrait * 1 + fight.power * 0.55
    goal.eye.s = spot.s - back
    goal.eye.x = spot.x * 0.92 - fight.x * fight.power * 0.16 - drift * 0.045
    goal.eye.h = 1.84 + portrait * 0.35 + spot.h * 0.86 - boost * 0.2 - overdrive * 0.2 + fight.power * 0.1
    goal.look.s = spot.s + 9
    goal.look.x = spot.x * 0.94 + fight.x * fight.power * 0.24 + drift * 0.08 + clamp(bend * 160, -0.6, 0.6)
    goal.look.h = 1.16 + spot.h * 0.86 - portrait * 0.2
    goal.fov = 60 + rush * 10 + boost * 10 - overdrive * 3
    goal.roll = lean * 0.2
  }

  /** The start screen: right behind the box with the heart. The camera floats a little, so that the picture is alive. */
  private frameTitle(view: View, { spot }: Subject): void {
    const { clock, camera: { aspect } } = this
    const layout = layoutFor(aspect)
    const { behind, right, high, turn, dip } = HANGS[layout.shape]
    view.eye.s = spot.s - behind
    view.eye.x = spot.x + right + Math.sin(clock * 0.41) * FLOATS
    view.eye.h = spot.h + high + Math.sin(clock * 0.29) * FLOATS
    view.look.s = view.eye.s + Math.cos(turn) * FAR
    view.look.x = view.eye.x + Math.sin(turn) * FAR
    view.look.h = view.eye.h - Math.tan(dip) * FAR
    view.fov = fieldOfView(layout) / (1 + this.portrait * TALL_LENS)
    view.roll = 0
  }

  private compose(subject: Subject, fight: Scene['fight']): void {
    const { goal, portrait } = this
    const { spot, lean } = subject
    goal.roll = 0
    const orbit = (angle: number, radius: number, height: number, lookHeight = 0.95) => {
      goal.eye.s = spot.s - Math.cos(angle) * radius
      goal.eye.x = spot.x + Math.sin(angle) * radius * this.flank
      goal.eye.h = spot.h + height
      goal.look.s = spot.s
      goal.look.x = spot.x
      goal.look.h = spot.h + lookHeight
    }
    /** An orbit that starts or ends behind the bike. From there it looks up the road, and from anywhere else at the bike, which would slip out of a tall screen otherwise. */
    const swing = (angle: number, radius: number, height: number, lookHeight: number) => {
      orbit(angle, radius + portrait, height, lookHeight)
      goal.look.s += (1 - smoothstep(0.02, 0.45, Math.abs(angle))) * 8
    }
    switch (this.mode) {
      case 'title':
        this.frameTitle(goal, subject)
        break
      case 'launch':
        this.follow(subject, fight)
        this.frameTitle(this.title, subject)
        mixView(goal, this.title, this.close)
        break
      case 'chase':
        this.follow(subject, fight)
        break
      case 'grid':
      case 'gate': {
        const [from, to] = SWEEPS[this.mode]
        const t = smoothstep(from, to, this.modeTime)
        swing(lerp(-2.62, 0, t), lerp(3.3, 3.6, t), lerp(0.75, 1.84, t), lerp(1.02, 1.15, t))
        goal.fov = lerp(46, 60, t)
        break
      }
      case 'wreck':
        orbit(0.55 + this.modeTime * 0.42, 6.2 + portrait * 1.5, 2.3, 0.35)
        goal.fov = 62
        break
      case 'finish': {
        // Swings round from the riding position to the rider's face while time runs slow, then keeps circling.
        const t = smoothstep(0, 1.5, this.modeTime)
        swing(t * 2.5 + this.modeTime * 0.32, lerp(3.8, 4.4 + portrait * 0.6, t), lerp(1.84, 1.15 + Math.sin(this.modeTime * 0.5) * 0.3, t), 1.2)
        goal.fov = lerp(60, 56, t)
        break
      }
      case 'arrive': {
        // Rises to take in the place at the end of the road, and comes down close behind the bike as it rolls in.
        const ahead = (onScreen.track.course.halls.at(-1)?.from ?? spot.s) - spot.s
        const up = smoothstep(0, 2.4, this.modeTime) * smoothstep(60, 250, ahead)
        const close = smoothstep(20, -50, ahead)
        const back = lerp(lerp(3.9, 2.7, close), 8.6, up) + portrait
        goal.eye.s = spot.s - back
        goal.eye.x = spot.x + close * (0.85 + Math.sin(this.modeTime * 0.4) * 0.15)
        goal.eye.h = spot.h + lerp(lerp(1.84, 1.62, close), 4.3, up)
        goal.look.s = spot.s + lerp(lerp(9, 6, close), 40, up)
        goal.look.x = spot.x - close * 0.7
        goal.look.h = spot.h + lerp(lerp(1.16, 0.95, close), 11.5, up)
        goal.fov = lerp(lerp(62, 50, close), 74, up)
        break
      }
      case 'stroll':
        // Close behind, and in no hurry at all.
        orbit(Math.sin(this.modeTime * 0.22) * 0.42, 3.5 + portrait * 1.2, 1.7, 1.12)
        goal.look.s += 3
        goal.roll = lean * 0.12
        goal.fov = 50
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
        Object.assign(goal.eye, this.kerb)
        Object.assign(goal.look, { s: spot.s, x: spot.x, h: spot.h + 0.8 })
        // A long lens that zooms out as the bike comes closer, like a camera crew at the trackside.
        goal.fov = clamp(2 * THREE.MathUtils.RAD2DEG * Math.atan(KERB_FRAMING / Math.hypot(spot.s - this.kerb.s, spot.x - this.kerb.x)), 8, 58)
        break
    }
    goal.fov += this.kick
    goal.eye.x = clamp(goal.eye.x, -WALL, WALL)
    goal.eye.h = Math.max(0.35, goal.eye.h)
    if (onScreen.track.course.halls.some(({ from, to }) => goal.eye.s > from - 10 && goal.eye.s < to + 10)) goal.eye.h = Math.min(goal.eye.h, INDOORS)
  }

  /** Smooths towards the goal. Along the road it stays locked, or speed would drag the camera behind. */
  private ease(subject: Subject, dt: number): void {
    const { view, goal } = this
    // Distances along the road are kept relative to the rider before smoothing.
    const moved = subject.spot.s - this.lastS
    this.lastS = subject.spot.s
    if (this.cutNext || Math.abs(moved) > ELSEWHERE) {
      this.cutNext = false
      mixView(view, goal, 1)
      roadPoint(view.eye.s, view.eye.x, view.eye.h, this.before)
      return
    }
    if (EXACT.has(this.mode)) {
      mixView(view, goal, 1)
      return
    }
    view.eye.s += moved
    view.look.s += moved
    // The finish starts from the riding position by itself, so it needs no extra smoothing.
    const settle = this.mode === 'chase' || this.mode === 'finish' ? 7.5 : 3.6
    view.eye.s = damp(view.eye.s, goal.eye.s, settle, dt)
    view.look.s = damp(view.look.s, goal.look.s, settle, dt)
    // A phone held upright shows little of the road, so a rider who is thrown across it would be out of the picture.
    const across = settle * (1 + this.portrait * 1.5 * smoothstep(1, 3, Math.abs(goal.eye.x - view.eye.x)))
    view.eye.x = damp(view.eye.x, goal.eye.x, across, dt)
    view.look.x = damp(view.look.x, goal.look.x, across * 0.9, dt)
    // Follows jumps closely, but irons out small bumps.
    const climb = settle * (subject.spot.h > 0.4 ? 1.9 : 1)
    view.eye.h = damp(view.eye.h, goal.eye.h, climb, dt)
    view.look.h = damp(view.look.h, goal.look.h, climb * 1.1, dt)
    view.fov = damp(view.fov, goal.fov, 5, dt)
    view.roll = damp(view.roll, goal.roll, 6, dt)
  }

  private apply(speed: number, dt: number): void {
    const { camera, picture, trauma, clock } = this
    const { eye, look } = picture
    const power = trauma * trauma
    const wave = (speed: number, phase: number) => Math.sin(clock * speed + phase) * 0.6 + Math.sin(clock * speed * 1.73 + phase * 2.1) * 0.4
    roadPoint(eye.s, eye.x + wave(31, 0.4) * power * 0.22, eye.h + wave(37, 1.9) * power * 0.2, camera.position)
    roadPoint(look.s, look.x + wave(27, 3.1) * power * 0.55, look.h + wave(33, 5.2) * power * 0.5, target)
    const { forward, up, right } = onScreen.track.frameAt(eye.s, frame)
    // Half of the road's banking, so the horizon still tilts a little in bends.
    const roll = picture.roll + wave(23, 4.4) * power * 0.06
    upward.set(0, 1, 0).lerp(up as THREE.Vector3, 0.6).addScaledVector(right as THREE.Vector3, roll).normalize()
    camera.up.copy(upward)
    camera.lookAt(target)
    // Tall screens show less to the sides, so they open up the lens instead. A takedown has already allowed for it.
    const fov = clamp(picture.fov * (1 + this.portrait * TALL_LENS * (1 - this.takedown.share)), 8, 104)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    // On the start screen everything stands still, but the picture looks as fast as the bike was a moment ago.
    if (this.close > 0) this.travel.copy(forward as THREE.Vector3).multiplyScalar(speed)
    else if (dt > 0) this.travel.subVectors(camera.position, this.before).divideScalar(dt)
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
