import * as THREE from 'three'
import type { Body } from '../sim/bodies'
import { createFrame, ROAD_HALF_WIDTH } from '../sim/track'
import { FRONT_AXLE, REAR_AXLE } from './bike-model'
import { onScreen } from './ribbon'
import { JOINTS, REST_JOINTS, type JointId, type Joints } from './skeleton'

/**
 * Crash physics. A falling rider or bike is a handful of points joined by rods: gravity pulls
 * the points, the rods keep them the right distance apart, and the road pushes back.
 */

interface Link {
  a: number
  b: number
  length: number
  /** 1 keeps the exact length. Lower lets it give. */
  stiff: number
  /** Only pushes apart, like a joint that will not fold flat. */
  minimum: boolean
}

export interface Impact {
  at: THREE.Vector3
  /** Metres a second into the surface. */
  force: number
  /** Metres a second along the surface. */
  slide: number
}

const GRAVITY = 14
const STEP = 1 / 120
const FENCE_TOP = 1.05

const frame = createFrame()
const delta = new THREE.Vector3()
const velocity = new THREE.Vector3()
const scratch = new THREE.Vector3()

export class Tumble {
  readonly points: THREE.Vector3[]
  /** Where every point was when this was made. */
  readonly rest: readonly THREE.Vector3[]
  private readonly before: THREE.Vector3[]
  private readonly links: readonly Link[]
  private readonly radii: readonly number[]
  private readonly grip: number
  private clock = 0
  /** Roughly where along the road the body is. */
  s = 0
  /** Set when the body has been thrown past the barrier and nothing can stop it falling. */
  overEdge = false

  constructor(rest: readonly THREE.Vector3[], links: readonly Link[], radii: readonly number[], grip: number) {
    this.rest = rest
    this.points = rest.map((point) => point.clone())
    this.before = rest.map((point) => point.clone())
    this.links = links
    this.radii = radii
    this.grip = grip
  }

  /** Starts falling from the current points. `spin` is in radians a second around the middle. */
  launch(s: number, speed: THREE.Vector3, spin: THREE.Vector3, overEdge: boolean): void {
    this.s = s
    this.overEdge = overEdge
    this.clock = 0
    const middle = this.middle(new THREE.Vector3())
    this.points.forEach((point, i) => {
      velocity.crossVectors(spin, delta.subVectors(point, middle)).add(speed)
      this.before[i].copy(point).addScaledVector(velocity, -STEP)
    })
  }

  middle(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, 0)
    for (const point of this.points) out.add(point)
    return out.multiplyScalar(1 / this.points.length)
  }

  step(dt: number, onImpact: (impact: Impact) => void): void {
    this.clock = Math.min(this.clock + dt, STEP * 6)
    while (this.clock >= STEP) {
      this.clock -= STEP
      this.advance(onImpact)
    }
  }

  private advance(onImpact: (impact: Impact) => void): void {
    const { points, before } = this
    points.forEach((point, i) => {
      velocity.subVectors(point, before[i]).multiplyScalar(0.9992)
      before[i].copy(point)
      point.add(velocity)
      point.y -= GRAVITY * STEP * STEP
    })
    for (let pass = 0; pass < 8; pass += 1) for (const link of this.links) this.hold(link)
    this.collide(onImpact)
  }

  private hold({ a, b, length, stiff, minimum }: Link): void {
    const { points } = this
    delta.subVectors(points[b], points[a])
    const distance = delta.length() || 1e-6
    if (minimum && distance >= length) return
    delta.multiplyScalar(((distance - length) / distance) * 0.5 * stiff)
    points[a].add(delta)
    points[b].sub(delta)
  }

  private collide(onImpact: (impact: Impact) => void): void {
    const { track } = onScreen
    track.frameAt(this.s, frame)
    const middle = this.middle(scratch)
    this.s += (middle.x - frame.position.x) * frame.forward.x + (middle.y - frame.position.y) * frame.forward.y
      + (middle.z - frame.position.z) * frame.forward.z
    track.frameAt(this.s, frame)
    const { position, right, up, forward } = frame
    this.points.forEach((point, i) => {
      const dx = point.x - position.x
      const dy = point.y - position.y
      const dz = point.z - position.z
      const ahead = this.s + dx * forward.x + dy * forward.y + dz * forward.z
      if (track.overGap(ahead)) return
      const across = dx * right.x + dy * right.y + dz * right.z
      const height = dx * up.x + dy * up.y + dz * up.z
      const radius = this.radii[i]
      const fence = ROAD_HALF_WIDTH - radius
      if (Math.abs(across) > ROAD_HALF_WIDTH + 0.7) return
      if (!this.overEdge && Math.abs(across) > fence && height < FENCE_TOP) {
        this.push(i, right, -(Math.abs(across) - fence) * Math.sign(across), 0.35, onImpact)
      }
      if (height < radius) this.push(i, up, radius - height, this.grip, onImpact)
    })
  }

  /** Moves a point out of a surface, bounces it a little and scrubs off speed along it. */
  private push(i: number, normal: { x: number; y: number; z: number }, depth: number, friction: number, onImpact: (impact: Impact) => void): void {
    const point = this.points[i]
    const last = this.before[i]
    velocity.subVectors(point, last).multiplyScalar(1 / STEP)
    const direction = Math.sign(depth)
    const into = -(velocity.x * normal.x + velocity.y * normal.y + velocity.z * normal.z) * direction
    point.x += normal.x * depth
    point.y += normal.y * depth
    point.z += normal.z * depth
    if (into <= 0) return
    delta.set(normal.x, normal.y, normal.z).multiplyScalar(into * direction)
    velocity.add(delta)
    const slide = velocity.length()
    if (into > 1.2 || slide > 6) onImpact({ at: point, force: into, slide })
    velocity.multiplyScalar(Math.max(0, 1 - friction * STEP * (4 + into * 2.2)))
    velocity.addScaledVector(delta, 0.32)
    last.copy(point).addScaledVector(velocity, -STEP)
  }
}

const jointIndex = Object.fromEntries(JOINTS.map((id, i) => [id, i])) as Record<JointId, number>

function linkOf(points: readonly THREE.Vector3[], a: number, b: number, stiff = 1, minimum = 0): Link {
  return { a, b, stiff, minimum: minimum > 0, length: minimum || points[a].distanceTo(points[b]) }
}

const RIDER_RODS: ReadonlyArray<readonly [JointId, JointId, number?]> = [
  ['pelvis', 'waist'], ['waist', 'neck'], ['neck', 'head'], ['pelvis', 'neck', 0.35],
  ['neck', 'shoulderL'], ['neck', 'shoulderR'], ['shoulderL', 'shoulderR'], ['waist', 'shoulderL'], ['waist', 'shoulderR'],
  ['pelvis', 'hipL'], ['pelvis', 'hipR'], ['hipL', 'hipR'], ['waist', 'hipL'], ['waist', 'hipR'],
  ['shoulderL', 'hipR', 0.25], ['shoulderR', 'hipL', 0.25], ['head', 'shoulderL', 0.6], ['head', 'shoulderR', 0.6],
  ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['wristL', 'handL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['wristR', 'handR'],
  ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'toeL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'toeR'],
  ['kneeL', 'toeL', 0.5], ['kneeR', 'toeR', 0.5], ['elbowL', 'handL', 0.6], ['elbowR', 'handR', 0.6],
]

/** Joints that must not fold through each other, with the least distance between them. */
const RIDER_GAPS: ReadonlyArray<readonly [JointId, JointId, number]> = [
  ['shoulderL', 'wristL', 0.2], ['shoulderR', 'wristR', 0.2], ['hipL', 'ankleL', 0.34], ['hipR', 'ankleR', 0.34],
  ['kneeL', 'kneeR', 0.16], ['ankleL', 'ankleR', 0.14], ['head', 'pelvis', 0.5], ['kneeL', 'neck', 0.3], ['kneeR', 'neck', 0.3],
  ['elbowL', 'waist', 0.16], ['elbowR', 'waist', 0.16],
]

const RIDER_RADII: Partial<Record<JointId, number>> = { pelvis: 0.13, waist: 0.11, neck: 0.1, head: 0.14, shoulderL: 0.08, shoulderR: 0.08 }

export function createRagdoll(): Tumble {
  const rest = JOINTS.map((id) => REST_JOINTS[id])
  const links = [
    ...RIDER_RODS.map(([a, b, stiff]) => linkOf(rest, jointIndex[a], jointIndex[b], stiff)),
    ...RIDER_GAPS.map(([a, b, least]) => linkOf(rest, jointIndex[a], jointIndex[b], 0.7, least)),
  ]
  return new Tumble(rest, links, JOINTS.map((id) => RIDER_RADII[id] ?? 0.055), 0.95)
}

export function readRagdoll(body: Tumble, out: Joints): void {
  JOINTS.forEach((id, i) => out[id].copy(body.points[i]))
}

/** Axles, bar ends, nose and tail: enough points for a bike to roll and slide believably. */
const BIKE_POINTS = [
  FRONT_AXLE, REAR_AXLE, new THREE.Vector3(-0.42, 0.93, -0.33), new THREE.Vector3(0.42, 0.93, -0.33),
  new THREE.Vector3(0, 0.8, -0.98), new THREE.Vector3(0, 0.95, 0.98), new THREE.Vector3(0, 0.22, 0),
] as const
const BIKE_RADII = [0.3, 0.318, 0.05, 0.05, 0.06, 0.06, 0.05]
const AXLE_MIDDLE = FRONT_AXLE.clone().add(REAR_AXLE).multiplyScalar(0.5)

/** Ties every point to every other one, for things that do not bend. */
function rigid(points: readonly THREE.Vector3[], radii: readonly number[], grip: number): Tumble {
  const links = points.flatMap((_, a) => points.slice(a + 1).map((_, i) => linkOf(points, a, a + 1 + i)))
  return new Tumble(points, links, radii, grip)
}

export const createBikeTumble = (): Tumble => rigid(BIKE_POINTS, BIKE_RADII, 0.55)

export function setTumble(body: Tumble, points: readonly THREE.Vector3[]): void {
  body.points.forEach((point, i) => point.copy(points[i]))
}

/** Puts something that does not bend where `matrix` says, just as it was made. */
export function standTumble({ points, rest }: Tumble, matrix: THREE.Matrix4): void {
  points.forEach((point, i) => point.copy(rest[i]).applyMatrix4(matrix))
}

const back = new THREE.Vector3()
const right = new THREE.Vector3()
const up = new THREE.Vector3()
const origin = new THREE.Vector3()

/** Rebuilds the bike's place in the world from its points. */
export function readBikeTumble(body: Tumble, out: THREE.Matrix4): void {
  const [front, rear, left, rightBar] = body.points
  back.subVectors(rear, front).normalize()
  right.subVectors(rightBar, left)
  right.addScaledVector(back, -right.dot(back)).normalize()
  up.crossVectors(back, right)
  origin.addVectors(front, rear).multiplyScalar(0.5)
  origin.addScaledVector(up, -AXLE_MIDDLE.y).addScaledVector(back, -AXLE_MIDDLE.z)
  out.makeBasis(right, up, back).setPosition(origin)
}

const WHEEL = 0.34

/** Something boxy, from its four wheels to the corners of its roof, with a point at each end to dig in. */
export function createBoxTumble({ halfWidth, halfLength, height }: Body): Tumble {
  const corners = [-1, 1].flatMap((z) => [-1, 1].flatMap((x) => [
    new THREE.Vector3(x * halfWidth, WHEEL, z * halfLength * 0.72), new THREE.Vector3(x * halfWidth * 0.8, height, z * halfLength * 0.6),
  ]))
  const ends = [-1, 1].map((z) => new THREE.Vector3(0, height * 0.4, z * halfLength))
  return rigid([...corners, ...ends], [...corners.map((_, i) => (i % 2 ? 0.05 : WHEEL)), 0.1, 0.1], 0.5)
}

/** Rebuilds the place of a box from its wheels: front left, front right, rear left, rear right. */
export function readBoxTumble({ points }: Tumble, out: THREE.Matrix4): void {
  const [frontLeft, , frontRight, , rearLeft, , rearRight] = points
  back.addVectors(rearLeft, rearRight).sub(frontLeft).sub(frontRight).normalize()
  right.addVectors(frontRight, rearRight).sub(frontLeft).sub(rearLeft)
  right.addScaledVector(back, -right.dot(back)).normalize()
  up.crossVectors(back, right)
  origin.addVectors(frontLeft, frontRight).add(rearLeft).add(rearRight).multiplyScalar(0.25).addScaledVector(up, -WHEEL)
  out.makeBasis(right, up, back).setPosition(origin)
}
