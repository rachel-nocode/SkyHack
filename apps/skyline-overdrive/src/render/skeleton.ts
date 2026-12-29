import * as THREE from 'three'
import { lerp } from '../sim/math'

/**
 * A rider is described by where twenty joints are. The riding pose, the fighting moves and the
 * crash physics all just move those points. This file turns points into bones.
 */

export const JOINTS = [
  'pelvis', 'waist', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR',
  'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR',
] as const
export type JointId = (typeof JOINTS)[number]
export type Joints = Record<JointId, THREE.Vector3>

/** Standing straight, arms a little out, facing -Z. Riders keep these limb lengths in every pose. */
const REST: Record<JointId, readonly [number, number, number]> = {
  pelvis: [0, 0.96, 0], waist: [0, 1.12, 0], neck: [0, 1.48, 0.01], head: [0, 1.645, -0.01],
  shoulderL: [-0.185, 1.415, 0.01], elbowL: [-0.35, 1.177, 0.01], wristL: [-0.498, 0.963, 0.01], handL: [-0.549, 0.889, 0.01],
  shoulderR: [0.185, 1.415, 0.01], elbowR: [0.35, 1.177, 0.01], wristR: [0.498, 0.963, 0.01], handR: [0.549, 0.889, 0.01],
  hipL: [-0.095, 0.92, 0], kneeL: [-0.105, 0.49, 0], ankleL: [-0.11, 0.085, 0.015], toeL: [-0.115, 0.03, -0.17],
  hipR: [0.095, 0.92, 0], kneeR: [0.105, 0.49, 0], ankleR: [0.11, 0.085, 0.015], toeR: [0.115, 0.03, -0.17],
}

export function createJoints(): Joints {
  return Object.fromEntries(JOINTS.map((id) => [id, new THREE.Vector3(...REST[id])])) as Joints
}

export const REST_JOINTS: Readonly<Joints> = createJoints()

const restLength = (a: JointId, b: JointId) => REST_JOINTS[a].distanceTo(REST_JOINTS[b])
export const LIMBS = {
  upperArm: restLength('shoulderR', 'elbowR'),
  foreArm: restLength('elbowR', 'wristR'),
  hand: restLength('wristR', 'handR'),
  thigh: restLength('hipR', 'kneeR'),
  shin: restLength('kneeR', 'ankleR'),
  foot: restLength('ankleR', 'toeR'),
  spine: restLength('waist', 'neck'),
  hips: restLength('pelvis', 'waist'),
  neck: restLength('neck', 'head'),
} as const

export const BONES = [
  'pelvis', 'chest', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
] as const
export type BoneId = (typeof BONES)[number]
export const BONE = Object.fromEntries(BONES.map((id, i) => [id, i])) as Record<BoneId, number>

/** Directions that cannot be read from the joints alone. */
export interface Aim {
  /** Where the visor points. */
  face: THREE.Vector3
  /** Which way each fist's grip runs: along the bar, or along a weapon. */
  fistL: THREE.Vector3
  fistR: THREE.Vector3
}

export function createAim(): Aim {
  return { face: new THREE.Vector3(0, 0, -1), fistL: new THREE.Vector3(0, 0, -1), fistR: new THREE.Vector3(0, 0, -1) }
}

const x = new THREE.Vector3()
const y = new THREE.Vector3()
const z = new THREE.Vector3()
const mid = new THREE.Vector3()
const rightward = new THREE.Vector3()
const chestFront = new THREE.Vector3()
const hipsFront = new THREE.Vector3()

/** A bone's place: Y runs from `from` to `to`, and Z leans as close as it can to `hint`. */
function place(out: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3, hint: THREE.Vector3): void {
  y.subVectors(to, from).normalize()
  x.crossVectors(y, hint)
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0)
  x.normalize()
  z.crossVectors(x, y).normalize()
  out.makeBasis(x, y, z).setPosition(from)
}

/** The way a knee or elbow points. Falls back to `other` when the limb is straight. */
function bendOf(root: THREE.Vector3, joint: THREE.Vector3, end: THREE.Vector3, other: THREE.Vector3): THREE.Vector3 {
  mid.addVectors(root, end).multiplyScalar(0.5).subVectors(joint, mid)
  const bent = Math.min(1, mid.length() / 0.06)
  return mid.normalize().multiplyScalar(bent).addScaledVector(other, 1.001 - bent)
}

/** Fills one world matrix per bone from the joints. */
export function poseBones(j: Joints, aim: Aim, out: readonly THREE.Matrix4[]): void {
  rightward.subVectors(j.hipR, j.hipL)
  y.subVectors(j.waist, j.pelvis)
  hipsFront.crossVectors(y, rightward).normalize()
  place(out[BONE.pelvis], j.pelvis, j.waist, hipsFront)
  rightward.subVectors(j.shoulderR, j.shoulderL)
  y.subVectors(j.neck, j.waist)
  chestFront.crossVectors(y, rightward).normalize()
  place(out[BONE.chest], j.waist, j.neck, chestFront)
  // The helmet turns on the middle of the head, and looks exactly where the rider looks.
  y.subVectors(j.head, j.neck)
  x.crossVectors(y, aim.face)
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0)
  x.normalize()
  out[BONE.head].makeBasis(x, y.crossVectors(aim.face, x), aim.face).setPosition(j.head)

  const back = rightward.copy(chestFront).negate()
  place(out[BONE.upperArmL], j.shoulderL, j.elbowL, bendOf(j.shoulderL, j.elbowL, j.wristL, back))
  place(out[BONE.foreArmL], j.elbowL, j.wristL, bendOf(j.shoulderL, j.elbowL, j.wristL, back))
  place(out[BONE.handL], j.wristL, j.handL, aim.fistL)
  place(out[BONE.upperArmR], j.shoulderR, j.elbowR, bendOf(j.shoulderR, j.elbowR, j.wristR, back))
  place(out[BONE.foreArmR], j.elbowR, j.wristR, bendOf(j.shoulderR, j.elbowR, j.wristR, back))
  place(out[BONE.handR], j.wristR, j.handR, aim.fistR)

  place(out[BONE.thighL], j.hipL, j.kneeL, bendOf(j.hipL, j.kneeL, j.ankleL, hipsFront))
  place(out[BONE.shinL], j.kneeL, j.ankleL, bendOf(j.hipL, j.kneeL, j.ankleL, hipsFront))
  place(out[BONE.footL], j.ankleL, j.toeL, mid.subVectors(j.kneeL, j.ankleL))
  place(out[BONE.thighR], j.hipR, j.kneeR, bendOf(j.hipR, j.kneeR, j.ankleR, hipsFront))
  place(out[BONE.shinR], j.kneeR, j.ankleR, bendOf(j.hipR, j.kneeR, j.ankleR, hipsFront))
  place(out[BONE.footR], j.ankleR, j.toeR, mid.subVectors(j.kneeR, j.ankleR))
}

/** The joints a rider was sculpted around: the middle ones, and those on the right. The left side mirrors them. */
export type SculptedPose = Record<string, [number, number, number]>

/** How much of a rider's extra bulk each bone takes, across and front to back. Lengths never change. */
const WIDENS: Partial<Record<BoneId, readonly [across: number, deep: number]>> = {
  pelvis: [0.8, 0.5], chest: [0.75, 0.6], head: [0, 0], handL: [0.35, 0.35], handR: [0.35, 0.35], footL: [0.25, 0.25], footR: [0.25, 0.25],
}

/** Bones the renderer can use directly. They live in world space, so nothing else moves them. `bulk` is 1 for an average build. */
export function createSkeleton(pose: SculptedPose, bulk: number): THREE.Skeleton {
  const joints = createJoints()
  const aim = createAim()
  const spot = (out: THREE.Vector3, name: string, side: string) => {
    out.set(...pose[name])
    if (side === 'L') out.x *= -1
  }
  for (const id of JOINTS) {
    const side = /[LR]$/.exec(id)?.[0] ?? ''
    spot(joints[id], side ? id.slice(0, -1) : id, side)
  }
  spot(aim.face, 'face', '')
  spot(aim.fistL, 'fist', 'L')
  spot(aim.fistR, 'fist', 'R')
  aim.face.normalize()
  const sculpted = BONES.map(() => new THREE.Matrix4())
  poseBones(joints, aim, sculpted)
  const bones = sculpted.map((matrix) => {
    const bone = new THREE.Bone()
    bone.matrixWorld.copy(matrix)
    return bone
  })
  const inverses = sculpted.map((matrix, i) => {
    const [across, deep] = WIDENS[BONES[i]] ?? [0.9, 0.9]
    return new THREE.Matrix4().makeScale(lerp(1, bulk, across), 1, lerp(1, bulk, deep)).multiply(matrix.clone().invert())
  })
  return new THREE.Skeleton(bones, inverses)
}

const toEnd = new THREE.Vector3()
const side = new THREE.Vector3()

/** Places a knee or elbow so both halves of a limb keep their length. May pull `end` back into reach. */
export function bendLimb(
  root: THREE.Vector3, joint: THREE.Vector3, end: THREE.Vector3, upper: number, lower: number, pole: THREE.Vector3,
): void {
  toEnd.subVectors(end, root)
  const reach = upper + lower - 0.002
  let distance = toEnd.length()
  if (distance > reach) {
    distance = reach
    end.copy(root).addScaledVector(toEnd.normalize(), distance)
  } else {
    distance = Math.max(distance, Math.abs(upper - lower) + 0.01)
    toEnd.normalize()
  }
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance)
  const out = Math.sqrt(Math.max(0, upper * upper - along * along))
  side.subVectors(pole, root)
  side.addScaledVector(toEnd, -side.dot(toEnd))
  if (side.lengthSq() < 1e-6) side.set(0, 1, 0)
  side.normalize()
  joint.copy(root).addScaledVector(toEnd, along).addScaledVector(side, out)
}
