import type { KnockoutCause, Phase, PickupKind, RaceEvent } from './events'
import { clamp, clamp01, sideOf } from './math'
import { KICK, WEAPONS } from './moves'
import {
  createRider, EDGE, inReach, isWindingUp, moveRider, startAttack, tickAttack,
  type Attack, type AttackKind, type Drive, type MoveResult, type Rider, type Side,
} from './rider'
import { createRival, driveRival, type Rival } from './rival-brain'
import { Rng } from './rng'
import { FIELD_SIZE, ROSTER } from './roster'
import { POINTS, rankFor, ScoreKeeper, type Rank } from './score'
import { SlowMotion } from './slow-motion'
import { GAP, LANES, stretchAt, TRACK_LENGTH, type StretchId } from './track'
import { Traffic, type Vehicle } from './traffic'

export interface RaceInput {
  /** -1 is hard left, 1 is hard right. */
  steer: number
  nitro: boolean
  brake: boolean
  /** True only on the step the button goes down. */
  strike: boolean
  kick: boolean
}

export interface Mine {
  id: number
  s: number
  x: number
  age: number
}

export interface Pickup {
  id: number
  kind: PickupKind
  s: number
  x: number
  taken: boolean
}

export interface RaceStats {
  score: number
  rank: Rank
  place: number
  knockouts: number
  nearMisses: number
  bestChain: number
  topSpeedMph: number
  seconds: number
}

export const NEUTRAL_INPUT: RaceInput = { steer: 0, nitro: false, brake: false, strike: false, kick: false }
export const PLAYER_ID = 0
export const PLAYER_HEALTH = 100
export const MPH = 2.23694

const MAX_STEP = 1 / 120
const COUNTDOWN = 3
const TIME_LIMIT = 150
const CRUISE = 52
const NITRO = 80
const BRAKE = 30
const NITRO_BURN = 0.3
const NITRO_REGEN = 0.035
const DOWN_SECONDS = 1.5
const TRAFFIC_DAMAGE = 95
const MINE_DAMAGE = 22
/** Slow motion for a takedown: nearly frozen at first, then speeding up as the rival tumbles. */
const TAKEDOWN = {
  usual: { scale: 0.14, hold: 0.3, recover: 1.45 },
  edge: { scale: 0.16, hold: 0.3, recover: 1.75 },
  last: { scale: 0.1, hold: 0.8, recover: 2 },
} as const
/** How long the player stays safe once the camera is back on the road. */
const TAKEDOWN_GRACE = 0.7
/** With less open road than this, the bike changes lane by itself during a takedown. */
const TAKEDOWN_SIGHT = 80
const INPUT_MEMORY = 0.18
const COMBO_MEMORY = 0.9

const PICKUPS: ReadonlyArray<readonly [PickupKind, number, number]> = [
  ['nitro', 350, -1.8], ['hammer', 610, -5.4], ['repair', 870, 1.8], ['chain', 1180, 5.4],
  ['nitro', 1390, -1.8], ['hammer', 1610, 1.8], ['repair', 1900, -5.4], ['nitro', 2160, 1.8],
  ['chain', 2420, -1.8], ['repair', 2860, 1.8], ['hammer', 3140, -5.4], ['nitro', 3400, -1.8],
  ['chain', 3620, 5.4], ['repair', 3780, -1.8], ['hammer', 4020, 1.8], ['nitro', 4240, -1.8],
]

/**
 * A rival on the way down. The camera leaves the road to watch, so until it is over
 * nothing can hurt the player and their bike finds its own way round traffic.
 */
export interface Takedown {
  rival: Rival
  side: Side
  overEdge: boolean
  /** Real seconds since it began, and until it ends. */
  age: number
  left: number
}

export class Race {
  readonly player: Rider = createRider(PLAYER_ID, PLAYER_HEALTH, 'pipe')
  readonly rivals: Rival[]
  readonly traffic: Traffic
  readonly mines: Mine[] = []
  readonly pickups: Pickup[]
  readonly score = new ScoreKeeper()
  readonly slow = new SlowMotion()

  phase: Phase = 'grid'
  /** Seconds since the lights went green. */
  time = 0
  nitro = 0.6
  boosting = false
  /** 0 to 1, how deep in another vehicle's slipstream the player is. */
  draft = 0
  knockouts = 0
  nearMisses = 0
  topSpeed = 0
  place = FIELD_SIZE
  stats: RaceStats | null = null
  /** How fast race time is running against real time. Below 1 in slow motion. */
  pace = 1
  takedown: Takedown | null = null

  private readonly rng: Rng
  private events: RaceEvent[] = []
  private countdown = COUNTDOWN + 0.4
  private lastCount = COUNTDOWN + 1
  private stretch: StretchId | null = null
  private input: RaceInput = NEUTRAL_INPUT
  private buffered: { kind: 'strike' | 'kick'; age: number } | null = null
  private sinceStrike = 0
  private facing: Side = 1
  private wasEmpty = false
  private nextMine = 1

  constructor(seed: number) {
    this.rng = new Rng(seed)
    this.traffic = new Traffic(new Rng(seed ^ 0x9e3779b9))
    this.rivals = ROSTER.map((profile, i) => createRival(i + 1, profile))
    this.pickups = PICKUPS.map(([kind, s, x], id) => ({ id, kind, s, x, taken: false }))
    this.player.x = LANES[1]
    this.rivals.forEach((rival, i) => {
      rival.s = 7 + i * 5.5
      rival.x = LANES[(i + 2) % LANES.length]
    })
  }

  /** Advances by real time. Slow motion and small physics steps are handled inside. */
  step(realDt: number, input: RaceInput): void {
    this.input = input
    if (input.strike) this.buffered = { kind: 'strike', age: 0 }
    if (input.kick) this.buffered = { kind: 'kick', age: 0 }
    this.pace = this.slow.tick(realDt)
    this.stepTakedown(realDt)
    let remaining = realDt * this.pace
    while (remaining > 1e-6) {
      const dt = Math.min(remaining, MAX_STEP)
      this.advance(dt)
      remaining -= dt
    }
  }

  /** Hands over everything that happened since the last call. */
  drainEvents(): RaceEvent[] {
    const { events } = this
    this.events = []
    return events
  }

  rider(id: number): Rider {
    return id === PLAYER_ID ? this.player : this.rivals[id - 1]
  }

  /** Rivals take turns, so a crowd is tense but fair. */
  mayAttack(rival: Rival): boolean {
    const { player } = this
    const limit = player.s > 1900 ? 2 : 1
    const busy = this.rivals.filter((other) => other.attack !== null).length
    return (
      this.phase === 'racing' && rival.cooldown <= 0 && busy < limit &&
      player.state !== 'down' && player.safe <= 0 && !player.airborne && !rival.airborne
    )
  }

  rivalAttacks(rival: Rival, kind: AttackKind): void {
    const move = rival.moves[rival.combo % rival.moves.length]
    startAttack(rival, kind, sideOf(this.player.x - rival.x), move)
    rival.combo += 1
    // The leader chains two swings before resting.
    const chaining = rival.profile.style === 'leader' && rival.combo % 2 === 1
    const rest = rival.profile.rest * (rival.enraged ? 0.7 : 1)
    rival.cooldown = move.windup + move.active + (chaining ? 0.12 : rest * this.rng.range(0.8, 1.25))
    this.emit({ type: 'tell', rider: rival.id, kind })
  }

  rivalEscapes(rival: Rival): void {
    this.emit({ type: 'escaped', rider: rival.id })
  }

  dropMine(rival: Rival): void {
    this.mines.push({ id: this.nextMine, s: rival.s - 1.6, x: rival.x, age: 0 })
    this.nextMine += 1
    this.emit({ type: 'mineDropped', rider: rival.id })
  }

  private emit(event: RaceEvent): void {
    this.events.push(event)
  }

  private stepTakedown(realDt: number): void {
    const { takedown, player } = this
    if (!takedown) return
    takedown.age += realDt
    takedown.left -= realDt
    player.safe = Math.max(player.safe, TAKEDOWN_GRACE)
    if (takedown.left <= 0) this.takedown = null
  }

  private advance(dt: number): void {
    if (this.phase === 'grid') {
      this.stepCountdown(dt)
      return
    }
    if (this.phase === 'racing') {
      this.time += dt
      this.score.step(dt)
    }
    this.traffic.step(this.player.s, dt)
    this.stepPlayer(dt)
    for (const rival of this.rivals) this.stepRival(rival, dt)
    this.keepApart()
    this.checkVehicles()
    this.checkMines(dt)
    this.checkPickups()
    if (this.phase === 'racing') this.checkProgress()
  }

  private stepCountdown(dt: number): void {
    this.countdown -= dt
    const count = Math.ceil(this.countdown)
    if (count < this.lastCount && count > 0) this.emit({ type: 'count', value: count })
    this.lastCount = count
    if (this.countdown > 0) return
    this.phase = 'racing'
    this.player.v = 24
    for (const rival of this.rivals) rival.v = 34
    this.emit({ type: 'go' })
  }

  // --- Player -------------------------------------------------------------

  private stepPlayer(dt: number): void {
    const { player } = this
    if (player.state === 'down') {
      this.stepWreck(dt)
      return
    }
    if (player.state === 'stagger' && player.stateTime > 0.28) player.state = 'ride'
    this.sinceStrike += dt
    if (this.sinceStrike > COMBO_MEMORY) player.combo = 0
    if (Math.abs(this.input.steer) > 0.25) this.facing = sideOf(this.input.steer)

    this.updateNitro(dt)
    this.updateDraft(dt)
    this.takeBufferedAttack(dt)

    const result = moveRider(player, this.playerDrive(), dt)
    this.reportMovement(player, result)
    this.topSpeed = Math.max(this.topSpeed, player.v)
    if (this.phase === 'racing') this.score.steady(player.v * dt * POINTS.metre)

    const attack = tickAttack(player, dt)
    if (attack) for (const rival of this.rivals) this.tryHitRival(rival, attack)
  }

  private playerDrive(): Drive {
    const { player, input } = this
    if (this.phase === 'finished') {
      return { speed: 34, speedRate: 0.7, drift: clamp(-player.x, -3, 3), driftRate: 3 }
    }
    const focus = this.nearestRival(7, 5)
    let speed = CRUISE + this.draft * 6
    let speedRate = 1.7
    if (this.boosting) {
      speed = NITRO
      speedRate = 2.8
    } else if (input.brake) {
      speed = BRAKE
      speedRate = 2.6
    } else if (focus) {
      // Falls in step with whoever is alongside, so fights hold together.
      speed = CRUISE + clamp((focus.s - player.s) * 1.8, -9, 9)
      speedRate = 4
    }
    let drift = player.state === 'stagger' ? player.vx * 0.4 : input.steer * (9.5 + player.v * 0.055)
    if (player.attack && player.attack.kind !== 'ram' && focus) {
      const gap = focus.x - player.attack.side * 1.6 - player.x
      drift += clamp(gap * 7, -8, 8) * (1 - Math.abs(input.steer) * 0.6)
    }
    if (this.takedown && this.traffic.clearAhead(player.s, player.x, 0.7) < TAKEDOWN_SIGHT) {
      drift = clamp((this.safestLane(player.s, player.x, 8) - player.x) * 5, -10, 10)
    }
    return { speed, speedRate, drift, driftRate: 9 }
  }

  private updateNitro(dt: number): void {
    const { player, input } = this
    const wants = input.nitro && !input.brake && player.state === 'ride' && this.phase === 'racing'
    const was = this.boosting
    this.boosting = wants && this.nitro > (was ? 0 : 0.06)
    if (this.boosting) {
      this.nitro = Math.max(0, this.nitro - NITRO_BURN * dt)
      if (!was) this.emit({ type: 'boost' })
    } else {
      this.nitro = clamp01(this.nitro + (NITRO_REGEN + this.draft * 0.14) * dt)
    }
    const empty = wants && this.nitro <= 0.001
    if (empty && !this.wasEmpty) this.emit({ type: 'empty' })
    this.wasEmpty = empty
  }

  private updateDraft(dt: number): void {
    const { player } = this
    const behind = (s: number, x: number, reach: number) =>
      s - player.s > 3 && s - player.s < reach && Math.abs(x - player.x) < 1.15
    const drafting =
      !player.airborne &&
      (this.rivals.some((rival) => rival.state === 'ride' && behind(rival.s, rival.x, 16)) ||
        this.traffic.vehicles.some((vehicle) => behind(vehicle.s, vehicle.x, 26)))
    this.draft = clamp01(this.draft + (drafting ? 1.6 : -2.4) * dt)
  }

  private takeBufferedAttack(dt: number): void {
    const { player, buffered } = this
    if (!buffered) return
    buffered.age += dt
    if (buffered.age > INPUT_MEMORY || this.phase !== 'racing') {
      this.buffered = null
      return
    }
    const { attack } = player
    const busy = attack !== null && attack.time < attack.move.windup + attack.move.active
    if (busy || player.state !== 'ride') return
    this.buffered = null

    const target = this.nearestRival(6, 5)
    const dx = target ? target.x - player.x : 0
    const side = target && Math.abs(dx) > 0.35 ? sideOf(dx) : this.facing
    const { moves } = WEAPONS[player.weapon]
    if (buffered.kind === 'kick') {
      startAttack(player, 'kick', side, KICK)
    } else {
      startAttack(player, 'strike', side, moves[player.combo % moves.length])
      player.combo += 1
      this.sinceStrike = 0
    }
    this.emit({ type: 'swing', rider: PLAYER_ID, kind: buffered.kind, weapon: player.weapon, side })
  }

  private nearestRival(depth: number, width: number): Rival | null {
    const { player } = this
    let best: Rival | null = null
    let bestDistance = Infinity
    for (const rival of this.rivals) {
      const ds = Math.abs(rival.s - player.s)
      const dx = Math.abs(rival.x - player.x)
      if (rival.state === 'down' || ds > depth || dx > width) continue
      const distance = ds + dx * 0.8
      if (distance < bestDistance) {
        bestDistance = distance
        best = rival
      }
    }
    return best
  }

  private hurtPlayer(damage: number, side: Side, shove: number, cause: KnockoutCause): void {
    const { player } = this
    player.health -= damage
    player.vx = side * shove
    player.state = 'stagger'
    player.stateTime = 0
    player.attack = null
    this.score.soften()
    if (player.health <= 0) this.wreckPlayer(cause, side)
  }

  private wreckPlayer(cause: KnockoutCause, side: Side): void {
    const { player } = this
    player.state = 'down'
    player.stateTime = 0
    player.health = 0
    player.attack = null
    player.vx = side * 3
    this.boosting = false
    this.takedown = null
    this.score.reset()
    this.slow.start(0.3, 0.45, 0.4)
    this.emit({ type: 'wreck', cause, side })
  }

  private stepWreck(dt: number): void {
    const { player } = this
    player.stateTime += dt
    player.v *= Math.exp(-2.1 * dt)
    player.s += player.v * dt
    player.h = Math.max(0, player.h - 9 * dt)
    if (player.stateTime < DOWN_SECONDS) return
    const nearGap = player.s > GAP.from - 130 && player.s < GAP.to
    if (nearGap) player.s = GAP.to + 8
    Object.assign(player, {
      ...createRider(PLAYER_ID, PLAYER_HEALTH, 'pipe'),
      s: player.s,
      x: this.safestLane(player.s, 0, 1),
      v: 44,
      safe: 2.2,
    })
    this.nitro = Math.max(this.nitro, 0.4)
    this.emit({ type: 'respawn' })
  }

  /** The lane with the most open road. Every metre away from `x` has to earn `cost` more metres of it. */
  private safestLane(s: number, x: number, cost: number): number {
    const worth = (lane: number) => Math.min(this.traffic.clearAhead(s, lane, 0.6), 200) - Math.abs(lane - x) * cost
    return LANES.reduce((best, lane) => (worth(lane) > worth(best) ? lane : best))
  }

  // --- Rivals -------------------------------------------------------------

  private stepRival(rival: Rival, dt: number): void {
    if (rival.state === 'down') {
      rival.stateTime += dt
      rival.v *= Math.exp(-0.9 * dt)
      rival.s += rival.v * dt
      return
    }
    const staggered = rival.state === 'stagger'
    const result = moveRider(rival, driveRival(rival, this, dt), dt)
    this.reportMovement(rival, result)
    if (result.barrier > 5.5) this.barrierSlam(rival, staggered)
    if (rival.attack === null) return

    const wasWinding = isWindingUp(rival)
    const attack = tickAttack(rival, dt)
    if (wasWinding && !isWindingUp(rival) && rival.attack) {
      this.emit({ type: 'swing', rider: rival.id, kind: rival.attack.kind, weapon: rival.weapon, side: rival.attack.side })
    }
    if (attack) this.tryHitPlayer(rival, attack)
  }

  private barrierSlam(rival: Rival, staggered: boolean): void {
    const side = sideOf(rival.x)
    const missedRam = rival.attack?.kind === 'ram'
    if (!staggered && !missedRam) return
    rival.attack = null
    rival.state = 'stagger'
    rival.stateTime = 0
    rival.staggerFor = missedRam ? 1.6 : 0.5
    rival.health -= missedRam ? 26 : 30
    if (missedRam) this.emit({ type: 'ramMissed', rider: rival.id })
    if (rival.health <= 0) this.knockOut(rival, 'barrier', side)
  }

  private tryHitRival(rival: Rival, attack: Attack): void {
    const { player } = this
    if (attack.touched.includes(rival.id) || !inReach(player, rival, attack)) return
    attack.touched.push(rival.id)

    const { move, kind } = attack
    const counter = isWindingUp(rival)
    const side = Math.abs(rival.x - player.x) > 0.4 ? sideOf(rival.x - player.x) : attack.side
    const guarded = rival.profile.guards && rival.state === 'ride' && kind === 'strike' && !move.heavy && !counter
    if (guarded) {
      rival.health = Math.max(1, rival.health - move.damage * 0.2)
      this.slow.start(0.2, 0.03, 0.05)
      this.emit({ type: 'blocked', rider: rival.id, side })
      return
    }
    const damage = move.damage * (counter ? 2 : 1)
    const strong = move.heavy || counter
    rival.health -= damage
    rival.vx = side * move.shove * (1 - rival.weight) * (counter ? 1.25 : 1)
    rival.attack = null
    rival.state = 'stagger'
    rival.stateTime = 0
    rival.staggerFor = strong || kind === 'kick' ? 0.6 : 0.34
    rival.cooldown = Math.max(rival.cooldown, rival.staggerFor + 0.35)

    this.score.style(counter ? POINTS.counter : move.heavy ? POINTS.heavy : POINTS.hit)
    this.nitro = clamp01(this.nitro + (counter ? 0.16 : 0.07))
    this.slow.start(0.06, strong ? 0.085 : 0.05, 0.08)
    this.emit({ type: 'hit', attacker: PLAYER_ID, victim: rival.id, kind, side, damage, heavy: strong, counter })
    this.wearWeapon(kind)

    if (rival.health <= 0) this.knockOut(rival, kind === 'kick' ? 'kick' : 'strike', side)
    else if (rival.profile.style === 'leader' && !rival.enraged && rival.health < rival.maxHealth / 2) {
      rival.enraged = true
      rival.modeTime = 5.2
      this.emit({ type: 'leaderEnraged' })
    }
  }

  private wearWeapon(kind: AttackKind): void {
    const { player } = this
    if (kind !== 'strike' || player.uses === Infinity) return
    player.uses -= 1
    if (player.uses > 0) return
    player.weapon = 'pipe'
    player.uses = Infinity
    player.combo = 0
    this.emit({ type: 'weaponBroke' })
  }

  private tryHitPlayer(rival: Rival, attack: Attack): void {
    const { player } = this
    if (attack.touched.includes(PLAYER_ID) || !inReach(rival, player, attack)) return
    attack.touched.push(PLAYER_ID)
    const { damage, shove, heavy } = attack.move
    this.emit({
      type: 'hit', attacker: rival.id, victim: PLAYER_ID, kind: attack.kind, side: attack.side, damage, heavy, counter: false,
    })
    this.slow.start(0.12, 0.05, 0.08)
    this.hurtPlayer(damage, attack.side, shove, 'strike')
  }

  private knockOut(rival: Rival, cause: KnockoutCause, side: Side): void {
    const reachesEdge = sideOf(rival.x) === side && Math.abs(rival.x) > EDGE - 3
    const overEdge = cause === 'barrier' || (reachesEdge && cause !== 'traffic')
    rival.state = 'down'
    rival.stateTime = 0
    rival.attack = null
    rival.health = 0

    const bonus = (cause === 'traffic' ? POINTS.trafficBonus : 0) + (overEdge ? POINTS.edgeBonus : 0)
    const score = this.score.style(rival.profile.bounty + bonus)
    this.knockouts += 1
    this.nitro = clamp01(this.nitro + 0.35)
    this.player.health = Math.min(PLAYER_HEALTH, this.player.health + 25)
    this.emit({ type: 'knockout', rider: rival.id, cause, side, overEdge, score })
    if (this.phase === 'racing' && this.player.state !== 'down') this.playTakedown(rival, side, overEdge)
  }

  private playTakedown(rival: Rival, side: Side, overEdge: boolean): void {
    const { scale, hold, recover } = TAKEDOWN[rival.profile.style === 'leader' ? 'last' : overEdge ? 'edge' : 'usual']
    this.slow.start(scale, hold, recover)
    this.takedown = { rival, side, overEdge, age: 0, left: hold + recover }
  }

  // --- World --------------------------------------------------------------

  private reportMovement(rider: Rider, result: MoveResult): void {
    const isPlayer = rider.id === PLAYER_ID
    if (result.jumped) {
      this.emit({ type: 'jump', rider: rider.id })
      const bigLeap = isPlayer && rider.s > GAP.from - 6 && rider.s < GAP.from + 12
      if (bigLeap) {
        this.slow.start(0.5, 0.7, 0.5)
        this.emit({ type: 'leap' })
      }
    }
    if (result.landed > 0) {
      this.emit({ type: 'land', rider: rider.id, force: result.landed, airTime: rider.airTime })
      if (isPlayer && rider.airTime > 0.5) this.score.style(rider.airTime * POINTS.airSecond)
    }
    if (result.barrier > 2.5) {
      this.emit({ type: 'scrape', rider: rider.id, side: sideOf(rider.x), force: result.barrier })
      if (isPlayer) rider.v *= 0.94
    }
    if (result.padded && isPlayer) this.emit({ type: 'pad' })
  }

  /** Riders bounce off each other instead of sharing the same space. */
  private keepApart(): void {
    const riders: Rider[] = [this.player, ...this.rivals]
    for (let i = 0; i < riders.length; i += 1) {
      for (let j = i + 1; j < riders.length; j += 1) {
        const a = riders[i]
        const b = riders[j]
        if (a.state === 'down' || b.state === 'down') continue
        const overlap = 1 - Math.abs(a.x - b.x)
        if (overlap <= 0 || Math.abs(a.s - b.s) > 1.9 || Math.abs(a.h - b.h) > 1.2) continue
        const push = (overlap / 2) * (a.x === b.x ? 1 : sideOf(a.x - b.x))
        a.x = clamp(a.x + push, -EDGE, EDGE)
        b.x = clamp(b.x - push, -EDGE, EDGE)
      }
    }
  }

  private checkVehicles(): void {
    for (const vehicle of this.traffic.vehicles) {
      this.checkNearMiss(vehicle)
      this.checkContact(this.player, vehicle)
      for (const rival of this.rivals) this.checkContact(rival, vehicle)
    }
  }

  private checkNearMiss(vehicle: Vehicle): void {
    const { player } = this
    if (vehicle.passed || vehicle.s > player.s) return
    vehicle.passed = true
    // In a takedown the bike steers itself, so a close pass earns nothing.
    const steering = this.phase === 'racing' && player.state === 'ride' && !this.takedown
    const space = Math.abs(vehicle.x - player.x) - vehicle.halfWidth
    if (!steering || space > 1.35 || player.v - vehicle.v < 12) return
    this.nearMisses += 1
    this.nitro = clamp01(this.nitro + 0.13)
    this.emit({ type: 'nearMiss', score: this.score.style(POINTS.nearMiss) })
  }

  private checkContact(rider: Rider, vehicle: Vehicle): void {
    if (rider.state === 'down') return
    const dx = rider.x - vehicle.x
    const ds = rider.s - vehicle.s
    const overlapX = vehicle.halfWidth + 0.34 - Math.abs(dx)
    const overlapS = vehicle.halfLength + 0.85 - Math.abs(ds)
    if (overlapX <= 0 || overlapS <= 0 || rider.h > vehicle.height) return

    const isPlayer = rider.id === PLAYER_ID
    if (rider.airborne && rider.vh < 0 && rider.h > vehicle.height - 1) {
      // Came down on the roof: bounce off it.
      rider.h = vehicle.height
      rider.vh = 8
      this.emit({ type: 'land', rider: rider.id, force: 8, airTime: 0 })
      return
    }
    const side = sideOf(dx)
    if (rider.state === 'stagger' && !isPlayer) {
      rider.health -= TRAFFIC_DAMAGE
      if (rider.health <= 0) {
        this.knockOut(rider as Rival, 'traffic', side)
        return
      }
      rider.state = 'ride'
    }
    const headOn = overlapS < overlapX && ds < 0
    if (isPlayer && headOn && rider.safe <= 0 && this.phase === 'racing') {
      this.wreckPlayer('traffic', side)
      return
    }
    rider.x += side * overlapX
    rider.vx = side * Math.max(3, Math.abs(rider.vx) * 0.4)
    if (isPlayer) this.emit({ type: 'bump', rider: rider.id, vehicle: vehicle.id, side })
  }

  private checkMines(dt: number): void {
    const { player } = this
    for (let i = this.mines.length - 1; i >= 0; i -= 1) {
      const mine = this.mines[i]
      mine.age += dt
      const touches = (rider: Rider) =>
        rider.state !== 'down' && Math.abs(rider.s - mine.s) < 1.5 && Math.abs(rider.x - mine.x) < 1.25 && rider.h < 1
      const victim = mine.age > 0.5 ? this.rivals.find((rival) => rival.state === 'stagger' && touches(rival)) : undefined
      const hitPlayer = player.safe <= 0 && touches(player)
      if (hitPlayer || victim) {
        this.mines.splice(i, 1)
        this.emit({ type: 'blast', s: mine.s, x: mine.x, hitPlayer })
        if (victim) this.knockOut(victim, 'mine', sideOf(victim.x - mine.x))
        if (hitPlayer) this.catchBlast(mine)
      } else if (mine.s < player.s - 30) {
        this.mines.splice(i, 1)
      }
    }
  }

  private catchBlast(mine: Mine): void {
    const { player } = this
    this.slow.start(0.2, 0.08, 0.15)
    this.hurtPlayer(MINE_DAMAGE, sideOf(player.x - mine.x || 1), 5, 'mine')
    if (player.state === 'down') return
    player.airborne = true
    player.airTime = 0
    player.vh = 7
    player.safe = 0.8
  }

  private checkPickups(): void {
    const { player } = this
    if (player.state === 'down') return
    for (const pickup of this.pickups) {
      const near = Math.abs(pickup.s - player.s) < 1.8 && Math.abs(pickup.x - player.x) < 1.5 && player.h < 2.2
      if (pickup.taken || !near) continue
      pickup.taken = true
      this.usePickup(pickup.kind)
      this.emit({ type: 'pickup', kind: pickup.kind })
    }
  }

  private usePickup(kind: PickupKind): void {
    const { player } = this
    switch (kind) {
      case 'nitro':
        this.nitro = clamp01(this.nitro + 0.5)
        break
      case 'repair':
        player.health = Math.min(PLAYER_HEALTH, player.health + 40)
        break
      default:
        player.weapon = kind
        player.uses = WEAPONS[kind].uses
        player.combo = 0
    }
  }

  private checkProgress(): void {
    const { player } = this
    const stretch = stretchAt(player.s)
    if (stretch.id !== this.stretch) {
      this.stretch = stretch.id
      this.emit({ type: 'stretch', id: stretch.id, name: stretch.name })
    }
    const ahead = this.rivals.filter((rival) => rival.state !== 'down' && rival.s > player.s).length
    const place = ahead + 1
    if (place !== this.place) {
      this.emit({ type: 'place', place, gained: place < this.place })
      this.place = place
    }
    if (player.s >= TRACK_LENGTH || this.time >= TIME_LIMIT) this.finish()
  }

  private finish(): void {
    const { player, score, place, time } = this
    this.phase = 'finished'
    this.boosting = false
    this.takedown = null
    score.finish(place, time)
    if (player.state === 'down') Object.assign(player, { state: 'ride', health: PLAYER_HEALTH })
    this.stats = {
      score: Math.round(score.total),
      rank: rankFor(score.total, place),
      place,
      knockouts: this.knockouts,
      nearMisses: this.nearMisses,
      bestChain: score.bestChain,
      topSpeedMph: Math.round(this.topSpeed * MPH),
      seconds: time,
    }
    this.slow.start(0.3, 0.7, 0.8)
    this.emit({ type: 'finish', place })
  }
}
