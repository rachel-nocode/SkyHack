import * as THREE from 'three'
import { throb } from '../sim/delivery'
import type { Art } from './art'
import type { Look } from './cast'
import { Figure } from './figure'
import { heartCard, heartMaterial } from './heart-light'
import type { Joints } from './skeleton'
import { bendLimb, createAim, createJoints, JOINTS, LIMBS } from './skeleton'

/** Metres from side to side of the heart on their back, and its beats a second. */
const HEART = 0.17
const RESTING = 1.1
const GOLD = new THREE.Color('#ffa836').multiplyScalar(1.15)

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** Where they sit, in the space of the bike, and how far they lean on whoever is in front. */
const SEAT = v(0, 1.075, 0.665)
const SPINE = v(0, 0.74, -0.67).normalize()
const HIPS = v(0, 0.94, -0.34).normalize()
/** The right side of the body. The left one mirrors it. */
const KNEE_OUT = v(0.95, 0.15, -0.9)
const ANKLE = v(0.215, 0.56, 0.5)
const TOE = v(0.06, -0.22, -0.97).normalize()
const ELBOW_OUT = v(0.8, -0.35, 0.2)
/** Where the hands hold on: in front of the rider's belly, one over the other. */
const HOLD = v(0.045, 0.03, -0.175)

/** Somebody on the back seat with their arms around whoever is in front, and a small golden heart on their jacket. */
export class Passenger {
  readonly group = new THREE.Group()
  private readonly figure: Figure
  private readonly heart = new THREE.Mesh(heartCard(HEART), heartMaterial(HEART))
  /** The pose in the space of the bike. */
  private readonly joints = createJoints()
  private readonly aim = createAim()

  constructor(look: Look, model: Art['rider'], suit: THREE.Texture, level: number) {
    this.figure = new Figure(look, model, suit, level)
    this.heart.matrixAutoUpdate = false
    this.heart.renderOrder = 8
    this.heart.material.uniforms.uTone.value.copy(GOLD)
    this.group.add(...this.figure.meshes, this.heart)
  }

  /** `bike` is the bike's place in the world, and `rider` the joints of whoever steers it, in the space of the bike. */
  update(bike: THREE.Matrix4, rider: Joints, time: number): void {
    this.sit(rider, time)
    const { joints, aim, figure } = this
    for (const id of JOINTS) figure.joints[id].copy(joints[id]).applyMatrix4(bike)
    for (const id of ['face', 'fistL', 'fistR'] as const) figure.aim[id].copy(aim[id]).transformDirection(bike)
    figure.follow()
    this.wearHeart(time)
  }

  private sit(rider: Joints, time: number): void {
    const { joints: j, aim } = this
    j.pelvis.copy(SEAT)
    j.waist.copy(j.pelvis).addScaledVector(HIPS, LIMBS.hips)
    j.neck.copy(j.waist).addScaledVector(SPINE, LIMBS.spine)
    // Looks around: at the sun, over the rider's shoulder, and at the city going by.
    const glance = 0.5 + 0.34 * Math.sin(time * 0.41) + 0.16 * Math.sin(time * 0.97)
    aim.face.set(Math.sin(glance), 0.06, -Math.cos(glance)).normalize()
    j.head.copy(j.neck).addScaledVector(HEAD.set(0.12 + glance * 0.14, 0.9, -0.34).normalize(), LIMBS.neck)
    for (const side of [1, -1] as const) {
      const end = side === 1 ? 'R' : 'L'
      const [shoulder, elbow, wrist, hand] = [j[`shoulder${end}`], j[`elbow${end}`], j[`wrist${end}`], j[`hand${end}`]]
      shoulder.copy(j.neck).addScaledVector(SPINE, -0.062)
      shoulder.x = side * 0.18
      hand.copy(rider.waist).add(OUT.set(side * HOLD.x, side * HOLD.y, HOLD.z))
      bendLimb(shoulder, elbow, hand, LIMBS.upperArm, LIMBS.foreArm + LIMBS.hand, POLE.copy(ELBOW_OUT).setX(side * ELBOW_OUT.x).add(shoulder))
      wrist.lerpVectors(elbow, hand, LIMBS.foreArm / (LIMBS.foreArm + LIMBS.hand))
      aim[`fist${end}`].set(0, 1, 0)

      const [hip, knee, ankle, toe] = [j[`hip${end}`], j[`knee${end}`], j[`ankle${end}`], j[`toe${end}`]]
      hip.copy(j.pelvis).addScaledVector(HIPS, -0.03)
      hip.x = side * 0.095
      ankle.copy(ANKLE).setX(side * ANKLE.x)
      bendLimb(hip, knee, ankle, LIMBS.thigh, LIMBS.shin, POLE.copy(KNEE_OUT).setX(side * KNEE_OUT.x).add(hip))
      toe.copy(ankle).addScaledVector(OUT.copy(TOE).setX(side * TOE.x), LIMBS.foot)
    }
  }

  /** Between the shoulders, flat on the leather. */
  private wearHeart(time: number): void {
    const { joints: j } = this.figure
    const { matrix, material: { uniforms } } = this.heart
    ACROSS.subVectors(j.shoulderR, j.shoulderL).normalize()
    UP.subVectors(j.neck, j.waist).normalize()
    OUT.crossVectors(ACROSS, UP).normalize()
    matrix.makeBasis(ACROSS, UP, OUT).setPosition(POLE.lerpVectors(j.waist, j.neck, 0.44).addScaledVector(OUT, 0.155))
    this.heart.matrixWorldNeedsUpdate = true
    uniforms.uSqueeze.value = throb((time * RESTING) % 1)
  }

  dispose(): void {
    this.figure.dispose()
    this.heart.geometry.dispose()
    this.heart.material.dispose()
  }
}

const HEAD = v()
const POLE = v()
const ACROSS = v()
const UP = v()
const OUT = v()
