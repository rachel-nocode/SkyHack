import * as THREE from 'three'
import { approach, clamp, clamp01, damp, lerp, smoothstep } from '../sim/math'
import type { WeaponId } from '../sim/moves'
import type { AttackKind, Side } from '../sim/rider'
import { BAR, GRIP, PEG, PEG_RADIUS } from './bike-model'
import { bendLimb, createAim, createJoints, LIMBS, type Aim, type Joints } from './skeleton'

/**
 * Works out the riding pose, in the bike's own space. Each frame starts from "tucked in and
 * holding the bars", then layers steering, jumps, swings, kicks and getting hit on top.
 */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** One moment of a swing, written for the right hand. The left hand uses its mirror image. */
interface Key {
  hand: THREE.Vector3
  weapon: THREE.Vector3
  /** Shoulder turn, positive towards the swinging side. */
  twist: number
  /** How far the body leans out, and how far it stands up from the seat. */
  out: number
  rise: number
}

interface Swing {
  ready: Key
  hit: Key
  after: Key
}

const key = (hand: [number, number, number], weapon: [number, number, number], twist: number, out: number, rise = 0): Key => ({
  hand: v(...hand), weapon: v(...weapon).normalize(), twist, out, rise,
})

const FOREHAND: Swing = {
  ready: key([0.5, 1.5, 0.36], [0.3, 0.72, 0.62], 0.75, 0.05, 0.05),
  hit: key([0.86, 1.16, -0.06], [0.97, -0.05, -0.22], 0.05, 0.26, 0.06),
  after: key([0.42, 1.02, -0.52], [0.1, -0.2, -0.97], -0.6, 0.12, 0.02),
}
const BACKHAND: Swing = {
  ready: key([0.02, 1.32, -0.44], [-0.72, 0.6, -0.3], -0.75, 0, 0.04),
  hit: key([0.86, 1.2, -0.1], [0.98, 0.06, 0.12], 0.1, 0.26, 0.06),
  after: key([0.68, 1.3, 0.42], [0.5, 0.35, 0.78], 0.7, 0.14, 0.03),
}
const SMASH: Swing = {
  ready: key([0.26, 1.86, 0.2], [-0.1, 0.62, 0.78], 0.45, 0.02, 0.2),
  hit: key([0.86, 1.2, -0.14], [0.86, -0.46, -0.2], -0.1, 0.4, 0.12),
  after: key([0.62, 0.74, -0.34], [0.42, -0.88, -0.2], -0.45, 0.36, 0.02),
}
const COMBO = [FOREHAND, BACKHAND, SMASH] as const

/** How far each side of the body is into something, from 0 to 1. Kept apart, so a blow to the right can still fade out while one to the left begins. */
class BothSides {
  1 = 0
  '-1' = 0
  /** Which way the body goes along with it: above zero is right. A body is heavier than an arm, so it trails behind a little. */
  pull = 0

  get most(): number {
    return Math.max(this[1], this[-1])
  }

  /** Brings the side in use to `goal`, and lets the other one go. The rates are for easing in and out. */
  step(using: Side | null, goal: number, quick: number, slow: number, dt: number): void {
    for (const side of [1, -1] as const) this[side] = side === using ? damp(this[side], goal, quick, dt) : damp(this[side], 0, slow, dt)
    this.pull = damp(this.pull, this[1] - this[-1], 26, dt)
  }
}

export interface PoseInput {
  speed: number
  /** Roll of the bike in radians, positive to the right. */
  lean: number
  steer: number
  boosting: boolean
  braking: boolean
  airborne: boolean
  /** 0 to 1 while standing still on the grid. */
  parked: number
  attack: { kind: AttackKind; side: Side; step: number; phase: 'windup' | 'active' | 'recover'; t: number; heavy: boolean } | null
  weapon: WeaponId
  staggered: boolean
  /** 1 while blocking with the weapon. */
  guarding: number
  cheer: number
}

export class RiderPose {
  readonly joints: Joints = createJoints()
  readonly aim: Aim = createAim()
  /** The hand holding the weapon. Swings to the left pass it across. */
  hand: Side = 1
  /** Where the weapon is on its way between the hands: -1 is the left one, 1 the right one. */
  carry = 1
  /** Direction the weapon points, in bike space. */
  readonly weapon = v(0, 0, 1)
  /** Turn of an overhead chain, in radians. */
  whirl = 0

  private time = Math.random() * 10
  private readonly from: Key = key([GRIP.x, GRIP.y + 0.02, GRIP.z], [0.4, -0.1, 0.9], 0, 0)
  private readonly now: Key = key([GRIP.x, GRIP.y + 0.02, GRIP.z], [0.4, -0.1, 0.9], 0, 0)
  private lastPhase: string | null = null
  private readonly armed = new BothSides()
  private readonly kick = new BothSides()
  private parked = 0
  private air = 0
  private tuck = 0
  private hang = 0
  private look = 0
  /** Spring that throws the body about when it gets hit: x sideways, y forwards. */
  private readonly shock = v(0, 0, 0)
  private readonly shockSpeed = v(0, 0, 0)

  /** 0 at rest, 1 in the middle of a swing. */
  get swinging(): number {
    return this.armed.most
  }

  /** Knocks the upper body sideways. */
  jolt(side: Side, power: number): void {
    this.shockSpeed.x += side * power
    this.shockSpeed.y += power * 0.35
  }

  land(power: number): void {
    this.shockSpeed.y += power
    this.shockSpeed.z -= power * 0.5
  }

  update(input: PoseInput, dt: number): void {
    this.time += dt
    this.air = damp(this.air, input.airborne ? 1 : 0, input.airborne ? 7 : 12, dt)
    this.tuck = damp(this.tuck, input.boosting ? 1 : input.braking ? -0.75 : 0.12, 5, dt)
    this.hang = damp(this.hang, clamp(input.lean * 1.4, -1, 1), 8, dt)
    this.look = damp(this.look, input.steer, 7, dt)
    // The foot is down as soon as the bike stands still, and comes back up gently.
    this.parked = Math.max(input.parked, damp(this.parked, 0, 9, dt))
    this.stepShock(dt)
    this.stepAttack(input, dt)
    this.solve(input)
  }

  private stepShock(dt: number): void {
    const { shock, shockSpeed } = this
    shockSpeed.addScaledVector(shock, -190 * dt).multiplyScalar(Math.exp(-11 * dt))
    shock.addScaledVector(shockSpeed, dt)
    shock.clampLength(0, 0.42)
  }

  private stepAttack({ attack, weapon, guarding }: PoseInput, dt: number): void {
    const { now, from } = this
    const swinging = attack !== null && attack.kind === 'strike'
    const kicking = attack !== null && attack.kind === 'kick'
    if (swinging) this.hand = attack.side
    this.carry = approach(this.carry, this.hand, dt * 24)
    const phase = attack ? `${attack.kind}${attack.step}${attack.phase}` : null
    if (phase !== this.lastPhase) {
      this.lastPhase = phase
      copyKey(from, now)
    }
    const kickGoal = !kicking ? 0 : attack.phase === 'windup' ? 0.35 * attack.t : attack.phase === 'active' ? 1 : 1 - attack.t
    // An arm that has just passed the weapon on gets out of the way sooner than one coming to rest.
    this.armed.step(swinging || guarding > 0.5 ? this.hand : null, 1, swinging ? 40 : 9, swinging ? 20 : 9, dt)
    this.kick.step(kicking ? attack.side : null, kickGoal, 34, 12, dt)

    if (swinging) {
      const swing = attack.heavy || weapon === 'hammer' ? SMASH : COMBO[attack.step % 2]
      if (attack.phase === 'windup') mixKeys(now, from, swing.ready, smoothstep(0, 0.45, attack.t))
      else if (attack.phase === 'active') {
        if (attack.t < 0.5) mixKeys(now, from, swing.hit, attack.t * 2)
        else mixKeys(now, swing.hit, swing.after, (attack.t - 0.5) * 2)
      } else copyKey(now, swing.after)
      if (weapon === 'chain') this.whirl += dt * (attack.phase === 'windup' ? 9 : 26)
    } else if (guarding > 0.5) {
      mixKeys(now, now, GUARD, 1 - Math.exp(-18 * dt))
    }
  }

  private solve(input: PoseInput): void {
    const { joints: j, now, armed, hang, tuck, air, kick, shock, time } = this
    const wind = clamp01(input.speed / 60)
    const buzz = Math.sin(time * 41) * 0.0022 * wind + Math.sin(time * 7.3) * 0.006 * wind
    const out = now.out * armed.pull - kick.pull * 0.2
    const rise = now.rise * armed.most + air * 0.13 - tuck * 0.012 + input.cheer * 0.2

    // Hips slide off the seat towards the inside of the bend.
    j.pelvis.set(hang * 0.13 + out * 0.4 + shock.x * 0.2, 0.968 + rise + buzz, 0.325 - tuck * 0.015 + air * 0.05 - input.cheer * 0.06)
    const forward = lerp(0.97, 0.52, clamp01(armed.most * 0.6 + kick.most * 0.7 + input.cheer)) + tuck * 0.2 - air * 0.12 + shock.y * 0.8
    const sway = hang * 0.17 + out * 0.95 + shock.x * 1.5
    const spine = SPINE.set(sway, 0.78 - Math.max(0, tuck) * 0.24, -forward).normalize()
    const twist = now.twist * armed.pull - kick.pull * 0.3 + shock.x * 0.8 - this.look * 0.08

    j.waist.copy(j.pelvis).addScaledVector(HIP_LINE.copy(spine).lerp(UP, 0.42).normalize(), LIMBS.hips)
    j.neck.copy(j.waist).addScaledVector(spine, LIMBS.spine)
    ACROSS.set(Math.cos(twist), -sway * 0.45, -Math.sin(twist)).normalize()
    ACROSS.addScaledVector(spine, -ACROSS.dot(spine)).normalize()
    for (const [side, shoulder, hip] of [[1, j.shoulderR, j.hipR], [-1, j.shoulderL, j.hipL]] as const) {
      shoulder.copy(j.neck).addScaledVector(ACROSS, side * 0.185).addScaledVector(spine, -0.062)
      hip.copy(j.pelvis).addScaledVector(SIDEWAYS, side * 0.095).addScaledVector(HIP_LINE, -0.03)
    }

    this.solveHead(input, spine)
    this.solveArms(input, wind)
    this.solveLegs()
  }

  private solveHead(input: PoseInput, spine: THREE.Vector3): void {
    const { joints: j, aim, now, armed, kick, shock } = this
    const glance = this.look * 0.3 + armed.pull * (0.55 - now.twist * 0.1) + kick.pull * 0.6
    aim.face.set(Math.sin(glance) + shock.x * 2.2, 0.02 - shock.y * 1.6 - Math.max(0, this.tuck) * 0.05, -Math.cos(glance)).normalize()
    HEAD_LINE.copy(spine).lerp(UP, 0.5).addScaledVector(SIDEWAYS, -input.lean * 0.18 + shock.x * 1.1).normalize()
    j.head.copy(j.neck).addScaledVector(HEAD_LINE, LIMBS.neck)
  }

  private solveArms(input: PoseInput, wind: number): void {
    const { joints: j, aim, now, hand, time } = this
    for (const side of [1, -1] as const) {
      const right = side === 1
      const armed = this.armed[side]
      const [shoulder, elbow, wrist, fist] = right
        ? [j.shoulderR, j.elbowR, j.wristR, j.handR] : [j.shoulderL, j.elbowL, j.wristL, j.handL]
      const grip = right ? aim.fistR : aim.fistL
      const holding = side === hand
      const onBar = TARGET.set(side * GRIP.x, GRIP.y, GRIP.z)
      grip.set(-side * BAR.x, -BAR.y, -BAR.z)
      if (holding) {
        // The fist closes around the weapon and the bar together, and lifts the weapon clear of the road in a bend.
        this.weapon.set(side * 0.82, -0.2 + Math.max(0, input.lean * side) * 0.95 + Math.sin(time * 23) * 0.02 * wind, 0.6).normalize()
        grip.copy(this.weapon).negate()
      }
      if (armed > 0.001) {
        onBar.lerp(SWUNG.copy(now.hand).setX(now.hand.x * side), armed)
        grip.lerp(SWUNG.copy(now.weapon).setX(now.weapon.x * side), armed).normalize()
      }
      if (holding && input.cheer > 0) {
        onBar.lerp(SWUNG.set(side * 0.3, 2.05 + Math.sin(time * 9) * 0.05, 0.02), input.cheer)
        grip.lerp(SWUNG.set(side * 0.2, 0.95, -0.2), input.cheer).normalize()
      }
      // Elbows sit out and down, and swing up as the arm lifts.
      const lift = clamp01((onBar.y - shoulder.y) * 1.6 + 0.2)
      POLE.copy(shoulder).add(SWUNG.set(side * 0.75, lerp(-0.6, 0.15, lift), lerp(0.35, 0.6, lift)))
      fist.copy(onBar)
      bendLimb(shoulder, elbow, fist, LIMBS.upperArm, LIMBS.foreArm + LIMBS.hand, POLE)
      wrist.lerpVectors(elbow, fist, LIMBS.foreArm / (LIMBS.foreArm + LIMBS.hand))
      if (!holding) continue
      this.weapon.lerp(SWUNG.copy(now.weapon).setX(now.weapon.x * side), armed)
      if (input.cheer > 0) this.weapon.lerp(SWUNG.set(side * 0.25, 0.95, 0.1), input.cheer)
      this.weapon.normalize()
    }
  }

  private solveLegs(): void {
    const { joints: j, parked, hang } = this
    for (const side of [1, -1] as const) {
      const right = side === 1
      const [hip, knee, ankle, toe] = right ? [j.hipR, j.kneeR, j.ankleR, j.toeR] : [j.hipL, j.kneeL, j.ankleL, j.toeL]
      // The ball of the foot rests on the peg, heel up.
      TOE.set(side * 0.1, -Math.sin(HEEL_UP), -Math.cos(HEEL_UP))
      SOLE.set(0, Math.cos(HEEL_UP), -Math.sin(HEEL_UP))
      ankle.set(side * PEG.x, PEG.y, PEG.z).addScaledVector(SOLE, ANKLE_HEIGHT + PEG_RADIUS).addScaledVector(TOE, -BALL)
      TOE.addScaledVector(SOLE, -TOE_DROP)
      // One foot down on the grid.
      if (side === -1 && parked > 0.001) {
        ankle.lerp(SWUNG.set(-0.4, 0.09, 0.12), parked)
        TOE.lerp(SWUNG.set(-0.25, -0.12, -0.95), parked)
      }
      const strike = this.kick[side]
      if (strike > 0.001) {
        const reach = smoothstep(0.3, 1, strike)
        ankle.lerp(SWUNG.set(side * lerp(0.42, 1.02, reach), lerp(0.86, 0.92, reach), lerp(-0.1, -0.02, reach)), smoothstep(0, 0.45, strike))
        TOE.lerp(SWUNG.set(side * 0.35, 0.72, -0.6), strike)
      }
      const inside = clamp01(hang * side)
      POLE.copy(hip).add(SWUNG.set(side * (0.3 + inside * 1.02), 0.2 - inside * 0.25, -1))
      bendLimb(hip, knee, ankle, LIMBS.thigh, LIMBS.shin, POLE)
      toe.copy(ankle).addScaledVector(TOE.normalize(), LIMBS.foot)
    }
  }
}

/** Metres from the ankle down to the sole, and along the sole to the ball of the foot. */
const ANKLE_HEIGHT = 0.085
const BALL = 0.115
/** The toe joint sits this much lower for every metre in front of the ankle. */
const TOE_DROP = 0.298
/** How far the feet tip forward on the pegs, in radians. */
const HEEL_UP = 0.35

const GUARD = key([0.36, 1.28, -0.3], [-0.35, 0.92, -0.1], -0.25, 0)
const UP = v(0, 1, 0)
const SIDEWAYS = v(1, 0, 0)
const SPINE = v(0, 0, 0)
const HIP_LINE = v(0, 0, 0)
const ACROSS = v(0, 0, 0)
const HEAD_LINE = v(0, 0, 0)
const TARGET = v(0, 0, 0)
const SWUNG = v(0, 0, 0)
const POLE = v(0, 0, 0)
const TOE = v(0, 0, 0)
const SOLE = v(0, 0, 0)

function copyKey(out: Key, from: Key): void {
  mixKeys(out, from, from, 0)
}

function mixKeys(out: Key, a: Key, b: Key, t: number): void {
  out.hand.lerpVectors(a.hand, b.hand, t)
  out.weapon.lerpVectors(a.weapon, b.weapon, t)
  if (out.weapon.lengthSq() < 0.01) out.weapon.set(1, 0, 0)
  out.weapon.normalize()
  out.twist = lerp(a.twist, b.twist, t)
  out.out = lerp(a.out, b.out, t)
  out.rise = lerp(a.rise, b.rise, t)
}
