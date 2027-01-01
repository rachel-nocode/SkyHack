import { BIKE, isHeavy, type Body } from './bodies'
import { clamp, damp, sideOf } from './math'
import { moveLength, WEAPONS, type Move, type WeaponId } from './moves'
import type { Track } from './track'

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

/** Shared state for anyone who rides or drives in a race. The player is id 0. */
export interface Rider {
  id: number
  body: Body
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

/** From a wreck until the player is back on the bike. */
export const DOWN_SECONDS = 1.5

/** Closest a bike's centre gets to the barrier. */
export const EDGE = BIKE.edge

export function createRider(id: number, health: number, weapon: WeaponId, weight = 0, body = BIKE): Rider {
  return {
    id, body, s: 0, x: 0, h: 0, v: 0, vx: 0, vh: 0, airborne: false, airTime: 0,
    health, maxHealth: health, weight, state: 'ride', stateTime: 0,
    weapon, uses: WEAPONS[weapon].uses, attack: null, combo: 0, swings: 0, safe: 0, surge: 0,
  }
}

/** Advances one rider along the road. Same rules for the player and the rivals. */
export function moveRider(rider: Rider, drive: Drive, track: Track, dt: number): MoveResult {
  const result: MoveResult = { landed: 0, jumped: false, barrier: 0, padded: false }
  const { edge } = rider.body
  if (!rider.airborne && !isHeavy(rider.body) && track.onPad(rider.s, rider.x)) {
    result.padded = rider.surge < PAD_TIME * 0.6
    rider.surge = PAD_TIME
  }
  const surging = rider.surge > 0
  const speed = surging ? Math.max(drive.speed, PAD_SPEED) : drive.speed
  const grip = rider.airborne ? 0.25 : 1
  rider.v = damp(rider.v, speed, (surging ? 5 : drive.speedRate) * grip, dt)
  rider.vx = damp(rider.vx, drive.drift, drive.driftRate * grip, dt)
  if (!rider.airborne) rider.vx -= track.curvatureAt(rider.s) * rider.v * rider.v * CENTRIFUGAL * dt

  rider.s += rider.v * dt
  rider.x += rider.vx * dt

  if (Math.abs(rider.x) > edge) {
    result.barrier = Math.abs(rider.vx)
    rider.x = sideOf(rider.x) * edge
    rider.vx *= -0.25
  }
  Object.assign(result, moveVertically(rider, track, dt))
  rider.stateTime += dt
  rider.safe = Math.max(0, rider.safe - dt)
  rider.surge = Math.max(0, rider.surge - dt)
  return result
}

/** Up a ramp, through the air, and down again. */
export function moveVertically(rider: Rider, track: Track, dt: number): Pick<MoveResult, 'landed' | 'jumped'> {
  const ramp = track.rampAt(rider.s, rider.x)
  const slope = ramp ? ramp.height / ramp.length : 0
  const ground = track.overGap(rider.s) ? -Infinity : ramp ? (rider.s - ramp.from) * slope : 0
  if (!rider.airborne && ground >= rider.h - 0.05) {
    rider.h = ground
    // Remember how fast the ramp lifts the bike, so leaving it launches at the right angle.
    rider.vh = slope * Math.min(rider.v, PAD_SPEED)
    return { landed: 0, jumped: false }
  }
  const jumped = !rider.airborne
  if (jumped) {
    rider.airborne = true
    rider.airTime = 0
  }
  rider.airTime += dt
  rider.vh -= GRAVITY * dt
  rider.h += rider.vh * dt
  if (rider.h > ground) return { landed: 0, jumped }
  const landed = Math.max(0.01, -rider.vh)
  rider.h = ground
  rider.vh = 0
  rider.airborne = false
  return { landed, jumped }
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

/** True while a charge can hit whoever is in the way. */
export function isRamming(rider: Rider): boolean {
  const { attack } = rider
  return attack?.kind === 'ram' && !isWindingUp(rider) && attack.time < attack.move.windup + attack.move.active
}

/** How much further apart two riders' middles are than two bikes would be, touching side by side or nose to tail. */
export const extraWidth = (a: Rider, b: Rider): number => a.body.halfWidth + b.body.halfWidth - BIKE.halfWidth * 2
export const extraLength = (a: Rider, b: Rider): number => a.body.halfLength + b.body.halfLength - BIKE.halfLength * 2

/** Moves are measured between two bikes. Anyone bigger is easier to reach, by as much as they stick out. */
export function inReach(attacker: Rider, target: Rider, attack: Attack): boolean {
  const dx = target.x - attacker.x
  const { reach, depth, bothSides } = attack.move
  const facing = bothSides || Math.abs(dx) < 0.4 || sideOf(dx) === attack.side
  return (
    facing &&
    target.state !== 'down' &&
    target.safe <= 0 &&
    Math.abs(dx) <= reach + extraWidth(attacker, target) &&
    Math.abs(target.s - attacker.s) <= depth + extraLength(attacker, target) &&
    Math.abs(target.h - attacker.h) <= 1.8
  )
}

export interface Overlap {
  x: number
  s: number
}

/** How far two riders are inside each other, or null while there is air between them. */
export function overlapOf(a: Rider, b: Rider): Overlap | null {
  const x = a.body.halfWidth + b.body.halfWidth - Math.abs(a.x - b.x)
  const s = a.body.halfLength + b.body.halfLength - Math.abs(a.s - b.s)
  const apart = x <= 0 || s < 0 || Math.abs(a.h - b.h) > Math.min(a.body.height, b.body.height)
  return apart ? null : { x, s }
}

/** Pushes two riders out of each other, by weight. Nose to tail they also end up at the same speed. */
export function separate(a: Rider, b: Rider, overlap: Overlap): void {
  const share = b.body.mass / (a.body.mass + b.body.mass)
  const bikes = a.body === BIKE && b.body === BIKE
  if (!bikes && overlap.s < overlap.x) {
    const [front, back, give] = a.s > b.s ? [a, b, share] : [b, a, 1 - share]
    front.s += overlap.s * give
    back.s -= overlap.s * (1 - give)
    if (back.v > front.v) {
      const together = back.v * give + front.v * (1 - give)
      front.v = together
      back.v = together
    }
    return
  }
  const push = overlap.x * (a.x === b.x ? 1 : sideOf(a.x - b.x))
  // Whoever is against the barrier can't give way any further, so the other one has to.
  const short = slide(a, push * share)
  slide(a, -slide(b, -push * (1 - share) - short))
}

/** Moves somebody across the road, as far as the barrier. Gives back how much of the way was missing. */
function slide(rider: Rider, by: number): number {
  const { x, body: { edge } } = rider
  rider.x = clamp(x + by, -edge, edge)
  return x + by - rider.x
}
