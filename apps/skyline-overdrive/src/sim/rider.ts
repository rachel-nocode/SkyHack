import { damp, sideOf } from './math'
import { moveLength, WEAPONS, type Move, type WeaponId } from './moves'
import { curvatureAt, onPad, overGap, rampAt, ROAD_HALF_WIDTH } from './track'

export type Side = -1 | 1
export type RiderState = 'ride' | 'stagger' | 'down'
export type AttackKind = 'strike' | 'kick' | 'ram'

export interface Attack {
  kind: AttackKind
  side: Side
  move: Move
  step: number
  time: number
  /** Riders this swing already touched, so one swing lands once. */
  touched: number[]
}

/** Shared state for anyone on two wheels. The player is id 0. */
export interface Rider {
  id: number
  s: number
  x: number
  h: number
  v: number
  vx: number
  vh: number
  airborne: boolean
  airTime: number
  health: number
  maxHealth: number
  weight: number
  state: RiderState
  stateTime: number
  weapon: WeaponId
  uses: number
  attack: Attack | null
  combo: number
  /** Side the last swing used, so swings alternate visually. */
  swings: number
  /** Seconds left of not being hittable. */
  safe: number
  /** Seconds left of boost-pad speed. */
  surge: number
}

export interface Drive {
  speed: number
  speedRate: number
  drift: number
  driftRate: number
}

export interface MoveResult {
  /** Downward speed at touchdown, zero when nobody landed. */
  landed: number
  jumped: boolean
  /** Sideways speed into the barrier, zero when clear. */
  barrier: number
  /** True on the step a boost pad fires. */
  padded: boolean
}

const GRAVITY = 24
const CENTRIFUGAL = 0.34
const PAD_SPEED = 84
const PAD_TIME = 1.1

/** Closest a bike's centre gets to the barrier. */
export const EDGE = ROAD_HALF_WIDTH - 0.55

export function createRider(id: number, health: number, weapon: WeaponId, weight = 0): Rider {
  return {
    id, s: 0, x: 0, h: 0, v: 0, vx: 0, vh: 0, airborne: false, airTime: 0,
    health, maxHealth: health, weight, state: 'ride', stateTime: 0,
    weapon, uses: WEAPONS[weapon].uses, attack: null, combo: 0, swings: 0, safe: 0, surge: 0,
  }
}

/** Advances one rider along the road. Same rules for the player and the rivals. */
export function moveRider(rider: Rider, drive: Drive, dt: number): MoveResult {
  const result: MoveResult = { landed: 0, jumped: false, barrier: 0, padded: false }
  if (!rider.airborne && onPad(rider.s, rider.x)) {
    result.padded = rider.surge < PAD_TIME * 0.6
    rider.surge = PAD_TIME
  }
  const surging = rider.surge > 0
  const speed = surging ? Math.max(drive.speed, PAD_SPEED) : drive.speed
  const grip = rider.airborne ? 0.25 : 1
  rider.v = damp(rider.v, speed, (surging ? 5 : drive.speedRate) * grip, dt)
  rider.vx = damp(rider.vx, drive.drift, drive.driftRate * grip, dt)
  if (!rider.airborne) rider.vx -= curvatureAt(rider.s) * rider.v * rider.v * CENTRIFUGAL * dt

  rider.s += rider.v * dt
  rider.x += rider.vx * dt

  if (Math.abs(rider.x) > EDGE) {
    result.barrier = Math.abs(rider.vx)
    rider.x = sideOf(rider.x) * EDGE
    rider.vx *= -0.25
  }
  moveVertically(rider, result, dt)
  rider.stateTime += dt
  rider.safe = Math.max(0, rider.safe - dt)
  rider.surge = Math.max(0, rider.surge - dt)
  return result
}

function moveVertically(rider: Rider, result: MoveResult, dt: number): void {
  const ramp = rampAt(rider.s, rider.x)
  const slope = ramp ? ramp.height / ramp.length : 0
  const ground = overGap(rider.s) ? -Infinity : ramp ? (rider.s - ramp.from) * slope : 0
  if (!rider.airborne && ground >= rider.h - 0.05) {
    rider.h = ground
    // Remember how fast the ramp lifts the bike, so leaving it launches at the right angle.
    rider.vh = slope * rider.v
    return
  }
  if (!rider.airborne) {
    rider.airborne = true
    rider.airTime = 0
    result.jumped = true
  }
  rider.airTime += dt
  rider.vh -= GRAVITY * dt
  rider.h += rider.vh * dt
  if (rider.h > ground) return
  result.landed = Math.max(0.01, -rider.vh)
  rider.h = ground
  rider.vh = 0
  rider.airborne = false
}

export function startAttack(rider: Rider, kind: AttackKind, side: Side, move: Move): void {
  rider.attack = { kind, side, move, step: rider.combo, time: 0, touched: [] }
  rider.swings += 1
}

/** Returns the attack while it can connect this instant, otherwise null. */
export function tickAttack(rider: Rider, dt: number): Attack | null {
  const { attack } = rider
  if (!attack) return null
  attack.time += dt
  if (attack.time >= moveLength(attack.move)) {
    rider.attack = null
    return null
  }
  const { windup, active } = attack.move
  return attack.time >= windup && attack.time < windup + active ? attack : null
}

export function isWindingUp(rider: Rider): boolean {
  return rider.attack !== null && rider.attack.time < rider.attack.move.windup
}

export function inReach(attacker: Rider, target: Rider, attack: Attack): boolean {
  const dx = target.x - attacker.x
  const { reach, depth, bothSides } = attack.move
  const facing = bothSides || Math.abs(dx) < 0.4 || sideOf(dx) === attack.side
  return (
    facing &&
    target.state !== 'down' &&
    target.safe <= 0 &&
    Math.abs(dx) <= reach &&
    Math.abs(target.s - attacker.s) <= depth &&
    Math.abs(target.h - attacker.h) <= 1.8
  )
}
