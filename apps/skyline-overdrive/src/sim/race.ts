import { isHeavy } from './bodies'
import { trackFor } from './courses'
import type { Delivery } from './delivery'
import type { KnockoutCause, Phase, PickupKind, RaceEvent } from './events'
import type { Goal } from './goal'
import { Hazards } from './hazards'
import { clamp, clamp01, sideOf } from './math'
import { KICK, WEAPONS, type Move, type WeaponId } from './moves'
import type { Outing } from './outing'
import { Overdrive, OVERDRIVE_BLAST, OVERDRIVE_POINTS, supercharged } from './overdrive'
import { Powers, RAM_TOLL, type PowerId } from './powers'
import { QUICK_RACE, type QuickRace } from './quick-race'
import {
  createRider, DOWN_SECONDS, extraLength, extraWidth, inReach, isRamming, isWindingUp, moveRider, overlapOf, separate, startAttack,
  tickAttack, type Attack, type AttackKind, type Drive, type MoveResult, type Overlap, type Rider, type Side,
} from './rider'
import { createRival, type Rival, type Tank } from './rival'
import { driveRival } from './rival-brain'
import { Rng } from './rng'
import { isBoss, type Fighter, type Meeting } from './roster'
import { POINTS, ScoreKeeper } from './score'
import { SlowMotion } from './slow-motion'
import { LANES, type Course, type StretchId, type Track } from './track'
import { Traffic, type Vehicle } from './traffic'

export interface RaceInput {
  /** -1 is hard left, 1 is hard right. */
  steer: number
  nitro: boolean
  brake: boolean
  /** True only on the step the button goes down. */
  strike: boolean
  kick: boolean
  overdrive: boolean
  /** How loud the crowd is, from 0 to 1. */
  cheer: number
}

export interface Pickup {
  id: number
  kind: PickupKind
  s: number
  x: number
  /** Only for something that flies to the player. */
  h: number
  taken: boolean
}

export type AnyGoal = QuickRace | Delivery | Outing

/** What riders keep when one road leads straight on to the next. */
export interface Kit {
  weapon: WeaponId
  uses: number
  nitro: number
  /** How full the overdrive meter is, from 0 to 1, and whether that is the rest of one that was saved. */
  meter: number
  rest: boolean
  /** Where across the road they ride, and how fast. */
  x: number
  v: number
}

/** A road, and something to do on it. */
export interface Ride {
  course: Course
  goal: () => AnyGoal
  /** For riders who come straight from the road before. */
  kit?: Kit
  /** True to hold the whole world still until somebody says go. */
  waits?: boolean
  /** What the player picked at the gates on the way here. */
  powers?: readonly PowerId[]
}

/** What gets counted on any ride. */
export interface RideStats {
  score: number
  knockouts: number
  nearMisses: number
  bestChain: number
  topSpeedMph: number
  seconds: number
}

export const NEUTRAL_INPUT: RaceInput = { steer: 0, nitro: false, brake: false, strike: false, kick: false, overdrive: false, cheer: 0 }
export const PLAYER_ID = 0
export const PLAYER_HEALTH = 100
export const MPH = 2.23694

const MAX_STEP = 1 / 120
/** While a ride waits for its rider, time as good as stands still. After the word go it needs this many seconds to get back up to speed. */
const WAITING = { pace: 0.015, wakes: 0.9 } as const
const COUNTDOWN = 3
const CRUISE = 52
const NITRO = 80
const BRAKE = 30
/** Overdrive, on the way to whoever is next. */
const DASH = 108
const NITRO_BURN = 0.3
const NITRO_REGEN = 0.035
/** Anyone starting again this close to a broken bridge could not make the jump, so they start on the far side. */
const RUN_UP = 130
/** Once the ride is over, the bike rolls to a stop this far short of where the road ends. */
const ROAD_END = 150
/** A car or a truck this far below a broken bridge is not coming back up. */
const LOST_BELOW = -1.5

const TRAFFIC_DAMAGE = 95
/** Hitting the barrier: on a missed charge, or after being knocked into it. */
const SLAM = {
  bike: { missed: 26, staggered: 30, dazed: 1.6 },
  heavy: { missed: 70, staggered: 40, dazed: 1.9 },
} as const
/** What a charge does to the wrong target, and to whoever was charging. */
const CRUNCH = { bike: 95, heavy: 80, charger: 30 } as const
/** Kicking something heavier than yourself pushes you away instead. */
const KICK_OFF = 9

/** Slow motion for a takedown: nearly frozen at first, then speeding up as the rival tumbles. */
const TAKEDOWN = {
  minor: { scale: 0.16, hold: 0.24, recover: 1.05 },
  usual: { scale: 0.14, hold: 0.3, recover: 1.45 },
  edge: { scale: 0.16, hold: 0.3, recover: 1.75 },
  last: { scale: 0.1, hold: 0.8, recover: 2 },
} as const
/** How long the player stays safe once the camera is back on the road. */
const TAKEDOWN_GRACE = 0.7
/** Slow motion at the finish: long enough to celebrate, or only for the blink of an eye when the road goes on. */
const FINISH = {
  over: { scale: 0.3, hold: 0.7, recover: 0.8 },
  ridesOn: { scale: 0.35, hold: 0.3, recover: 0.5 },
} as const
/** Metres a second backwards for whoever runs into a closing gate. */
const GATE_BOUNCE = 7
/** With less open road than this, the bike changes lane by itself during a takedown. */
const TAKEDOWN_SIGHT = 80
const INPUT_MEMORY = 0.18
const COMBO_MEMORY = 0.9
/** How near a tank a swing has to land. */
const TANK_REACH = 2.3
/** How long whoever is near stays off balance when overdrive starts, and how hard they are pushed. */
const BLAST = { dazed: 0.9, shove: 5 } as const
/** In overdrive, traffic goes flying a moment before the bike would touch it. */
const SMASH_REACH = 1.2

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
  readonly seed: number
  readonly track: Track
  readonly goal: AnyGoal
  /** True when the player comes straight from the road before, with everything they had there. */
  readonly flyingStart: boolean
  /** True when the world stands still around the player until somebody says go. */
  readonly waits: boolean
  readonly player: Rider = createRider(PLAYER_ID, PLAYER_HEALTH, 'pipe')
  /** Everyone who has turned up so far, in order of their ids. */
  readonly rivals: Rival[] = []
  readonly traffic: Traffic
  readonly hazards = new Hazards()
  readonly pickups: Pickup[]
  readonly score = new ScoreKeeper()
  readonly slow = new SlowMotion()
  readonly overdrive = new Overdrive()
  readonly powers: Powers

  phase: Phase = 'grid'
  /** Seconds since the player got the controls. */
  time = 0
  nitro = 0.6
  boosting = false
  /** 0 to 1, how deep in another vehicle's slipstream the player is. */
  draft = 0
  knockouts = 0
  nearMisses = 0
  topSpeed = 0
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

  constructor(seed: number, { course, goal, kit, waits = false, powers }: Ride = QUICK_RACE) {
    this.seed = seed
    this.rng = new Rng(seed)
    this.powers = new Powers(powers)
    this.track = trackFor(course)
    this.traffic = new Traffic(this.track, new Rng(seed ^ 0x9e3779b9))
    this.pickups = course.pickups.map(([kind, s, x], id) => ({ id, kind, s, x, h: 0, taken: false }))
    this.flyingStart = kit !== undefined
    this.waits = waits
    this.goal = goal()
    this.goal.setUp(this)
    if (kit) this.unpack(kit)
  }

  /** What the player takes along to the next road. */
  get kit(): Kit {
    const { player: { weapon, uses, x, v }, nitro, overdrive: { meter, rest } } = this
    return { weapon, uses, nitro, meter, rest, x, v }
  }

  /** True while the player has the controls. That is behind the last gate too, if the road goes on there. */
  get riding(): boolean {
    const { ridesOn }: Goal = this.goal
    return this.phase === 'racing' || (this.phase === 'finished' && ridesOn === true)
  }

  /** True while nothing moves, because nobody has said go yet. */
  get still(): boolean {
    return this.waits && this.phase === 'grid'
  }

  /** Nobody starts with less nitro than they would have without a kit. */
  private unpack({ nitro, meter, rest, ...rider }: Kit): void {
    Object.assign(this.player, rider)
    Object.assign(this.overdrive, { meter, rest })
    this.nitro = Math.max(this.nitro, nitro)
  }

  /** Puts someone new on the road. They keep the same id, and place in `rivals`, for the whole ride. */
  addRival(fighter: Fighter, meeting: Meeting): Rival {
    const rival = createRival(this.rivals.length + 1, fighter, meeting)
    this.rivals.push(rival)
    return rival
  }

  /** Gives the player the controls. */
  begin(): void {
    const { goal }: { goal: Goal } = this
    if (this.still) this.slow.start(WAITING.pace, 0, WAITING.wakes)
    this.phase = 'racing'
    goal.begin?.(this)
    this.emit({ type: 'go' })
  }

  /** Advances by real time. Slow motion and small physics steps are handled inside. */
  step(realDt: number, input: RaceInput): void {
    if (this.still) {
      this.pace = WAITING.pace
      return
    }
    this.input = input
    if (this.input.strike) this.buffered = { kind: 'strike', age: 0 }
    if (this.input.kick) this.buffered = { kind: 'kick', age: 0 }
    this.stepOverdrive(realDt)
    this.pace = this.slow.tick(realDt) * this.overdrive.world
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

  emit(event: RaceEvent): void {
    this.events.push(event)
    const { goal }: { goal: Goal } = this
    goal.hear?.(this, event)
  }

  /** Ends the ride and counts everything up. Whoever is left rides on. */
  finish(): RideStats {
    const { player, score } = this
    this.phase = 'finished'
    this.boosting &&= this.riding
    this.takedown = null
    if (this.overdrive.save()) this.endOverdrive()
    if (player.state === 'down') Object.assign(player, { state: 'ride', health: PLAYER_HEALTH })
    const { scale, hold, recover } = FINISH[this.riding ? 'ridesOn' : 'over']
    this.slow.start(scale, hold, recover)
    this.emit({ type: 'finish' })
    return {
      score: Math.round(score.total),
      knockouts: this.knockouts,
      nearMisses: this.nearMisses,
      bestChain: score.bestChain,
      topSpeedMph: Math.round(this.topSpeed * MPH),
      seconds: this.time,
    }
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
    this.powers.step(this, dt)
    this.keepApart()
    this.checkVehicles()
    this.hazards.step(this, dt)
    this.checkPickups()
    const { goal }: { goal: Goal } = this
    goal.tick?.(this, dt)
    if (this.phase !== 'racing') return
    this.checkStretch()
    this.goal.step(this, dt)
  }

  private stepCountdown(dt: number): void {
    this.countdown -= dt
    const count = Math.ceil(this.countdown)
    if (count < this.lastCount && count > 0) this.emit({ type: 'count', value: count })
    this.lastCount = count
    if (this.countdown <= 0) this.begin()
  }

  // --- Overdrive ----------------------------------------------------------

  private stepOverdrive(realDt: number): void {
    const { overdrive, input } = this
    if (this.phase === 'racing') {
      if (overdrive.cheer(input.cheer, realDt)) this.emit({ type: 'overdriveReady' })
      const blast = !overdrive.rest
      if (input.overdrive && this.player.state !== 'down' && overdrive.tap()) {
        if (overdrive.on) this.startOverdrive(blast)
        else this.endOverdrive()
      }
    }
    if (overdrive.tick(realDt)) this.endOverdrive()
  }

  /** Everything slows down but the player. */
  private startOverdrive(blast: boolean): void {
    this.takedown = null
    this.score.boost = OVERDRIVE_POINTS
    this.slow.stop()
    if (blast) this.blast()
    this.emit({ type: 'overdrive', on: true, blast })
  }

  /** Whoever is near loses their balance. */
  private blast(): void {
    this.slow.start(0.1, 0.12, 0.2)
    for (const rival of this.rivals) {
      if (rival.state === 'down' || Math.abs(this.stepsTo(rival)) > OVERDRIVE_BLAST) continue
      this.daze(rival, BLAST.dazed)
      if (!isHeavy(rival.body)) rival.vx = sideOf(rival.x - this.player.x) * BLAST.shove
    }
  }

  private endOverdrive(): void {
    this.score.boost = 1
    this.player.safe = Math.max(this.player.safe, TAKEDOWN_GRACE)
    this.emit({ type: 'overdrive', on: false, left: this.overdrive.meter })
  }

  /** Points for doing something with style. They fill up the next overdrive too. */
  style(points: number): number {
    const earned = this.score.style(points)
    if (this.overdrive.reward(earned, this.powers.spark)) this.emit({ type: 'overdriveReady' })
    return earned
  }

  /** In overdrive, traffic is no longer in the way. Nor is it for whoever has a ram and the nitro for it. */
  private smash(vehicle: Vehicle): boolean {
    const { player, overdrive: { on } } = this
    if (!(on || this.powers.smashes(this)) || !insideOf(vehicle, player, SMASH_REACH)) return false
    if (!on) this.nitro = Math.max(0, this.nitro - RAM_TOLL)
    const side = sideOf(vehicle.x - player.x)
    this.traffic.fling(vehicle, side, player.v * 0.85)
    this.style(POINTS.smash)
    this.slow.start(0.1, 0.05, 0.08)
    this.emit({ type: 'smashed', s: vehicle.s, x: vehicle.x, side })
    return true
  }

  // --- Player -------------------------------------------------------------

  private stepPlayer(dt: number): void {
    const { player, overdrive } = this
    if (player.state === 'down') {
      this.stepWreck(dt)
      return
    }
    if (overdrive.on) player.safe = Math.max(player.safe, 0.2)
    if (player.state === 'stagger' && player.stateTime > 0.28) player.state = 'ride'
    // In overdrive the player's own moves run at their usual speed, while the world crawls.
    const own = dt * overdrive.quick
    this.sinceStrike += own
    if (this.sinceStrike > COMBO_MEMORY) player.combo = 0
    if (Math.abs(this.input.steer) > 0.25) this.facing = sideOf(this.input.steer)

    this.updateNitro(dt)
    this.updateDraft(dt)
    this.takeBufferedAttack(own)

    const result = moveRider(player, this.playerDrive(), this.track, dt)
    this.reportMovement(player, result)
    this.topSpeed = Math.max(this.topSpeed, player.v)
    if (this.phase === 'racing') this.score.steady(player.v * dt * POINTS.metre)

    const attack = tickAttack(player, own)
    if (!attack) return
    if (this.hazards.bat(this, attack)) {
      this.style(POINTS.counter)
      this.slow.start(0.08, 0.07, 0.1)
    }
    for (const rival of this.rivals) this.tryHitRival(rival, attack)
  }

  private playerDrive(): Drive {
    const { player, input } = this
    if (!this.riding) return { ...this.rollOut(), drift: clamp(-player.x, -3, 3), driftRate: 3 }
    const { cruise = CRUISE }: Goal = this.goal
    const focus = this.nearestRival(7, 5)
    const { on, quick } = this.overdrive
    let speed = cruise + this.draft * 6
    let speedRate = 1.7
    if (on && !focus) {
      speed = this.dashSpeed()
      speedRate = 6
    } else if (this.boosting && !on) {
      speed = NITRO
      speedRate = 2.8
    } else if (input.brake) {
      speed = BRAKE
      speedRate = 2.6
    } else if (focus) {
      // Falls in step with whoever is alongside, so fights hold together.
      speed = CRUISE + clamp(this.stepsTo(focus) * 1.8, -9, 9)
      speedRate = 4
    }
    let drift = player.state === 'stagger' ? player.vx * 0.4 : input.steer * (9.5 + player.v * 0.055)
    if (player.attack && player.attack.kind !== 'ram' && focus) {
      const gap = focus.x - player.attack.side * (1.6 + extraWidth(player, focus)) - player.x
      drift += clamp(gap * 7, -8, 8) * (1 - Math.abs(input.steer) * 0.6)
    }
    if (this.takedown && this.traffic.clearAhead(player.s, player.x, 0.7) < TAKEDOWN_SIGHT) {
      drift = clamp((this.safestLane(player.s, player.x, 8) - player.x) * 5, -10, 10)
    }
    return { speed, speedRate, drift: drift * quick, driftRate: 9 * quick }
  }

  /** As fast as it goes, but slow enough to pull up right beside the next rival ahead. */
  private dashSpeed(): number {
    const next = this.nearestRival(90, Infinity)
    const steps = next ? this.stepsTo(next) : 0
    return next && steps > 0 ? clamp(next.v + steps * 1.6, CRUISE, DASH) : DASH
  }

  /** The ride is over, and the bike comes to a stop: on the spot, at the place it was going to, or in its own time. */
  private rollOut(): Pick<Drive, 'speed' | 'speedRate'> {
    const { lost, won, arrival }: Goal = this.goal
    const road = this.track.end - ROAD_END - this.player.s
    if (lost) return { speed: 0, speedRate: 0.7 }
    if (won && arrival) return { speed: Math.min(arrival.speed, Math.sqrt(2 * arrival.brake * Math.max(0, road))), speedRate: 5 }
    return { speed: clamp(road * 0.2, 0, 34), speedRate: 0.7 }
  }

  /** Metres to go until level with a rival. Beside something long, there is room to move along it. */
  private stepsTo(rival: Rival): number {
    const away = rival.s - this.player.s
    const free = extraLength(rival, this.player)
    return away - clamp(away, -free, free)
  }

  private updateNitro(dt: number): void {
    const { player, input } = this
    const wants = input.nitro && !input.brake && player.state === 'ride' && this.riding
    const was = this.boosting
    this.boosting = wants && this.nitro > (was ? 0 : 0.06)
    if (this.boosting) {
      if (!this.overdrive.on) this.nitro = Math.max(0, this.nitro - NITRO_BURN * dt)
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
    const swing = (kind: AttackKind, move: Move) => {
      const made = this.powers.forge(move, kind)
      startAttack(player, kind, side, this.overdrive.on ? supercharged(made) : made)
    }
    if (buffered.kind === 'kick') swing('kick', KICK)
    else {
      swing('strike', moves[player.combo % moves.length])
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
      const ds = Math.abs(this.stepsTo(rival))
      const dx = Math.max(0, Math.abs(rival.x - player.x) - extraWidth(rival, player))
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

  /** Thrown into the air by something going off at `x`. */
  blowPlayer(damage: number, cause: KnockoutCause, x: number): void {
    const { player } = this
    this.slow.start(0.2, 0.08, 0.15)
    this.hurtPlayer(damage, sideOf(player.x - x || 1), 5, cause)
    if (player.state === 'down') return
    player.airborne = true
    player.airTime = 0
    player.vh = 7
    player.safe = 0.8
  }

  /** Off the bike. Says no if it was a crash that does not count. */
  private wreckPlayer(cause: KnockoutCause, side: Side): boolean {
    const { player } = this
    if (this.powers.spare(this, side)) return false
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
    return true
  }

  private stepWreck(dt: number): void {
    const { player } = this
    player.stateTime += dt
    player.v *= Math.exp(-2.1 * dt)
    player.s += player.v * dt
    player.h = Math.max(0, player.h - 9 * dt)
    if (player.stateTime < DOWN_SECONDS) return
    const gap = this.track.course.gaps.find(({ from, to }) => player.s > from - RUN_UP && player.s < to)
    if (gap) player.s = gap.to + 8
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

  // --- What the rivals' brains can ask for ----------------------------------

  mayAttack(rival: Rival): boolean {
    const { player } = this
    const busy = this.rivals.filter((other) => other.attack !== null).length
    return (
      this.phase === 'racing' && rival.cooldown <= 0 && busy < this.goal.attackers(this) &&
      player.state !== 'down' && (player.safe <= 0 || this.overdrive.on) && !player.airborne && !rival.airborne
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
    this.hazards.dropMine(rival)
    this.emit({ type: 'mineDropped', rider: rival.id })
  }

  rollBarrels(rival: Rival, count: 1 | 2): void {
    this.hazards.rollBarrels(rival, this.player.x, count)
    this.emit({ type: 'barrelRolled', rider: rival.id })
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
    const result = moveRider(rival, driveRival(rival, this, dt), this.track, dt)
    this.reportMovement(rival, result)
    if (rival.h < LOST_BELOW) {
      this.knockOut(rival, 'fall', rival.side)
      return
    }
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
    const missedRam = rival.attack?.kind === 'ram'
    if (!staggered && !missedRam) return
    const { missed, staggered: bounced, dazed } = SLAM[isHeavy(rival.body) ? 'heavy' : 'bike']
    this.daze(rival, missedRam ? dazed : 0.5)
    if (missedRam) this.emit({ type: 'ramMissed', rider: rival.id })
    this.hurtRival(rival, missedRam ? missed : bounced, 'barrier', sideOf(rival.x))
  }

  daze(rival: Rival, seconds: number): void {
    rival.attack = null
    rival.state = 'stagger'
    rival.stateTime = 0
    rival.staggerFor = seconds
  }

  /** Takes health off a rival for anything but a swing, and puts them out if that was the last of it. */
  hurtRival(rival: Rival, damage: number, cause: KnockoutCause, side: Side): void {
    if (rival.state === 'down') return
    const { tanks } = rival
    if (tanks.length > 0) {
      const next = tanks.find((tank) => tank.health > 0 && tank.side === side) ?? tanks.find((tank) => tank.health > 0)
      if (next) this.hurtTank(rival, next, Math.min(damage, next.health), cause, side)
      return
    }
    rival.health -= damage
    if (rival.health <= 0) this.knockOut(rival, cause, side)
  }

  /** A rig has no health of its own. It lasts as long as its fuel tanks do. */
  private hurtTank(rival: Rival, tank: Tank, damage: number, cause: KnockoutCause, side: Side): void {
    tank.health -= damage
    rival.health = rival.tanks.reduce((sum, { health }) => sum + Math.max(0, health), 0)
    if (tank.health > 0) return
    const left = rival.tanks.filter(({ health }) => health > 0).length
    this.emit({ type: 'tankBurst', rider: rival.id, tank: rival.tanks.indexOf(tank), left })
    if (left === 0) {
      this.knockOut(rival, cause, side)
      return
    }
    rival.enraged = left <= rival.tanks.length / 2
    this.daze(rival, 1.5)
    this.slow.start(0.12, 0.16, 0.3)
  }

  private tryHitRival(rival: Rival, attack: Attack): void {
    const { player } = this
    if (attack.touched.includes(rival.id) || !inReach(player, rival, attack)) return
    attack.touched.push(rival.id)

    const { move, kind } = attack
    const side = Math.abs(rival.x - player.x) > 0.4 ? sideOf(rival.x - player.x) : attack.side
    if (isHeavy(rival.body)) {
      this.hitVehicle(rival, attack, side)
      return
    }
    const counter = isWindingUp(rival)
    const guarded = rival.profile.guards && rival.state === 'ride' && kind === 'strike' && !move.heavy && !counter
    if (guarded) {
      rival.health = Math.max(1, rival.health - move.damage * 0.2)
      this.bounceOff(rival, side)
      return
    }
    const damage = move.damage * (counter ? 2 : 1)
    const strong = move.heavy || counter
    rival.health -= damage
    rival.vx = side * move.shove * (1 - rival.weight) * (counter ? 1.25 : 1)
    this.daze(rival, strong || kind === 'kick' ? 0.6 : 0.34)
    rival.cooldown = Math.max(rival.cooldown, rival.staggerFor + 0.35)

    this.landHit(rival, attack, side, damage, strong, counter)
    if (rival.health <= 0) this.knockOut(rival, kind === 'kick' ? 'kick' : 'strike', side)
    else if (rival.profile.style === 'leader' && !rival.enraged && rival.health < rival.maxHealth / 2) {
      rival.enraged = true
      rival.modeTime = 5.2
      this.emit({ type: 'leaderEnraged', rider: rival.id })
    }
  }

  /** Nothing on two wheels can knock a car off its line. It takes the damage and carries on. */
  private hitVehicle(rival: Rival, attack: Attack, side: Side): void {
    const { player } = this
    const { move, kind } = attack
    if (kind === 'kick' && !this.powers.has('boots')) player.vx = -side * KICK_OFF
    const tank = this.tankBeside(rival)
    if (rival.tanks.length > 0 && !tank) {
      this.bounceOff(rival, side)
      return
    }
    const damage = move.damage * (rival.state === 'stagger' ? 1.5 : 1)
    this.landHit(rival, attack, side, damage, move.heavy, false)
    if (tank) this.hurtTank(rival, tank, damage, 'strike', side)
    else this.hurtRival(rival, damage, 'strike', side)
  }

  /** The tank of a rig that the player is level with, if that one is still whole. */
  tankBeside({ tanks, s, x }: Rival): Tank | undefined {
    const { player } = this
    return tanks.find((tank) => tank.health > 0 && tank.side === sideOf(player.x - x) && Math.abs(tank.s - (player.s - s)) < TANK_REACH)
  }

  private bounceOff(rival: Rival, side: Side): void {
    this.slow.start(0.2, 0.03, 0.05)
    this.emit({ type: 'blocked', rider: rival.id, side })
  }

  /** Everything the player gets for a swing that connects. */
  private landHit(rival: Rival, { kind, move }: Attack, side: Side, damage: number, strong: boolean, counter: boolean): void {
    this.style(counter ? POINTS.counter : move.heavy ? POINTS.heavy : POINTS.hit)
    this.nitro = clamp01(this.nitro + (counter ? 0.16 : 0.07))
    this.slow.start(0.06, strong ? 0.085 : 0.05, 0.08)
    this.emit({ type: 'hit', attacker: PLAYER_ID, victim: rival.id, kind, side, damage, heavy: strong, counter })
    this.wearWeapon(kind)
    this.powers.passOn(this, rival, damage, side)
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

  knockOut(rival: Rival, cause: KnockoutCause, side: Side): void {
    const reachesEdge = sideOf(rival.x) === side && Math.abs(rival.x) > rival.body.edge - 3
    const overEdge = cause === 'barrier' || cause === 'fall' || (reachesEdge && cause !== 'traffic')
    rival.state = 'down'
    rival.stateTime = 0
    rival.attack = null
    rival.health = 0

    if (cause === 'gate') {
      // The ride is over, so nobody gets points for it.
      rival.v = -GATE_BOUNCE
      this.emit({ type: 'knockout', rider: rival.id, cause, side, overEdge: false, score: 0 })
      return
    }
    const bonus = (cause === 'traffic' ? POINTS.trafficBonus : 0) + (overEdge ? POINTS.edgeBonus : 0)
    const score = this.style(rival.profile.bounty + bonus)
    this.knockouts += 1
    this.nitro = clamp01(this.nitro + 0.35)
    this.player.health = Math.min(PLAYER_HEALTH, this.player.health + 25)
    this.emit({ type: 'knockout', rider: rival.id, cause, side, overEdge, score })
    if (this.phase === 'racing' && this.player.state !== 'down') this.playTakedown(rival, side, overEdge)
  }

  private playTakedown(rival: Rival, side: Side, overEdge: boolean): void {
    if (this.overdrive.on && !isBoss(rival.profile)) {
      // A rampage does not stop for a closer look.
      this.slow.start(0.06, 0.1, 0.14)
      return
    }
    if (this.overdrive.save()) this.endOverdrive()
    const { scale, hold, recover } = TAKEDOWN[isBoss(rival.profile) ? 'last' : rival.profile.minor ? 'minor' : overEdge ? 'edge' : 'usual']
    this.slow.start(scale, hold, recover)
    this.takedown = { rival, side, overEdge, age: 0, left: hold + recover }
  }

  // --- World --------------------------------------------------------------

  private reportMovement(rider: Rider, result: MoveResult): void {
    const isPlayer = rider.id === PLAYER_ID
    if (result.jumped) {
      this.emit({ type: 'jump', rider: rider.id })
      const bigLeap = this.track.course.gaps.some(({ from }) => rider.s > from - 6 && rider.s < from + 12)
      if (bigLeap && isPlayer) {
        this.slow.start(0.5, 0.7, 0.5)
        this.emit({ type: 'leap' })
      }
      // Too heavy to fly. It rolls off the end of the ramp and drops.
      if (bigLeap && isHeavy(rider.body)) rider.vh = 0
    }
    if (result.landed > 0) {
      this.emit({ type: 'land', rider: rider.id, force: result.landed, airTime: rider.airTime })
      if (isPlayer && rider.airTime > 0.5) this.style(rider.airTime * POINTS.airSecond)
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
        const overlap = overlapOf(a, b)
        if (!overlap) continue
        separate(a, b, overlap)
        if (a.id !== PLAYER_ID) this.checkCrunch(a as Rival, b as Rival)
      }
    }
  }

  /** A car in full swing hits whoever is in the way. That includes its own side. */
  private checkCrunch(a: Rival, b: Rival): void {
    const [charger, other] = isHeavy(a.body) && isRamming(a) ? [a, b] : [b, a]
    if (!isHeavy(charger.body) || !isRamming(charger)) return
    const side = sideOf(other.x - charger.x)
    const both = isHeavy(other.body)
    this.emit({ type: 'crunch', rider: charger.id, other: other.id, side })
    this.slow.start(0.15, 0.1, 0.2)
    this.daze(charger, SLAM.heavy.dazed)
    this.daze(other, SLAM.heavy.dazed)
    other.vx = side * 9
    this.hurtRival(other, both ? CRUNCH.heavy : CRUNCH.bike, 'crash', side)
    this.hurtRival(charger, both ? CRUNCH.heavy : CRUNCH.charger, 'crash', side === 1 ? -1 : 1)
  }

  private checkVehicles(): void {
    for (const vehicle of [...this.traffic.vehicles]) {
      if (this.smash(vehicle)) continue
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
    this.emit({ type: 'nearMiss', score: this.style(POINTS.nearMiss) })
  }

  private checkContact(rider: Rider, vehicle: Vehicle): void {
    if (rider.state === 'down') return
    const overlap = insideOf(vehicle, rider)
    if (!overlap) return

    const isPlayer = rider.id === PLAYER_ID
    if (rider.airborne && rider.vh < 0 && rider.h > vehicle.height - 1) {
      // Came down on the roof: bounce off it.
      rider.h = vehicle.height
      rider.vh = 8
      this.emit({ type: 'land', rider: rider.id, force: 8, airTime: 0 })
      return
    }
    const side = sideOf(rider.x - vehicle.x)
    const wild = rider.state === 'stagger' || (isHeavy(rider.body) && isRamming(rider))
    if (wild && !isPlayer) {
      const rival = rider as Rival
      this.hurtRival(rival, TRAFFIC_DAMAGE, 'traffic', side)
      if (rider.health <= 0) return
      rider.state = 'ride'
      rider.attack = null
    }
    const headOn = overlap.s < overlap.x && rider.s < vehicle.s
    if (isPlayer && headOn && rider.safe <= 0 && this.phase === 'racing') {
      // Somebody has to go, and if it is not the player, it is the car.
      if (!this.wreckPlayer('traffic', side)) this.traffic.fling(vehicle, side === 1 ? -1 : 1, rider.v * 0.85)
      return
    }
    rider.x += side * overlap.x
    rider.vx = side * Math.max(3, Math.abs(rider.vx) * 0.4)
    if (isPlayer) this.emit({ type: 'bump', rider: rider.id, vehicle: vehicle.id, side })
  }

  private checkPickups(): void {
    const { player } = this
    if (player.state === 'down') return
    for (const pickup of this.pickups) {
      const near = Math.abs(pickup.s - player.s) < 1.8 && Math.abs(pickup.x - player.x) < 1.5 && player.h - pickup.h < 2.2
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
      case 'cell':
        // For the box, not the bike. The delivery listens out for it.
        break
      default:
        player.weapon = kind
        player.uses = WEAPONS[kind].uses
        player.combo = 0
    }
  }

  private checkStretch(): void {
    const { id, name } = this.track.stretchAt(this.player.s)
    if (id === this.stretch) return
    this.stretch = id
    this.emit({ type: 'stretch', id, name })
  }
}

/** How far a rider is inside one of the ordinary vehicles, or null while there is air between them. `reach` counts as part of the rider. */
function insideOf(vehicle: Vehicle, { body, s, x, h }: Rider, reach = 0): Overlap | null {
  const across = vehicle.halfWidth + body.slim - Math.abs(x - vehicle.x)
  const along = vehicle.halfLength + body.short + reach - Math.abs(s - vehicle.s)
  return across <= 0 || along <= 0 || h > vehicle.height ? null : { x: across, s: along }
}
