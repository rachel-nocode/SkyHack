import { isHeavy } from './bodies'
import type { ChargeSource, GateBonus, RaceEvent } from './events'
import type { Arrival, Goal } from './goal'
import { clamp01, lerp, sideOf } from './math'
import { offerFor, wayAt, type PowerId } from './powers'
import { PLAYER_ID, type Race, type RideStats } from './race'
import { setMode, type Rival } from './rival'
import { Rng } from './rng'
import type { Fighter } from './roster'
import type { Rank } from './score'
import { LANES, TRACK_START, type Course } from './track'

export type AreaId = 'golden' | 'thunderhead' | 'rustworks' | 'neon' | 'dawn'

export interface Entrance {
  foe: Fighter
  /** Waiting on the road, coming up from behind, or dropping in from above. */
  from: 'ahead' | 'behind' | 'above'
  /** Seconds after the wave starts. */
  after?: number
  /** Metres from the middle of the road. */
  x?: number
}

export interface Wave {
  /** Metres from the start line. With the road already clear, a wave comes early, but never before `from`. */
  from: number
  at: number
  /** The first wave has none, and goes by the name of the area. */
  title?: string
  note: string
  foes: readonly Entrance[]
  /** Called in when a rig is down to its last tanks. */
  backup?: readonly Entrance[]
  /** How many may attack at the same moment. */
  attackers: number
  /** How many other vehicles share the road. */
  crowd: number
}

/** When the first wave of an area comes: it is already there as the player rides in. */
export const AT_THE_GATE = { from: TRACK_START, at: TRACK_START } as const

/** One area of the story: a road, and everyone waiting on it. */
export interface Area {
  id: AreaId
  name: string
  course: Course
  waves: readonly Wave[]
  /** Share of the box's battery used every second. */
  drain: number
  /** How fast the gang swings here. 1 is easy going, and less leaves less time to react. */
  tempo: number
  /** For the last one, which leads to somebody's door. */
  arrival?: Arrival
}

export interface DeliveryStats extends RideStats {
  rank: Rank
  foes: number
  wrecks: number
  /** Battery left at the gate, from 0 to 1. */
  charge: number
}

/** What a knockout puts back in the battery. */
const GAIN = { minor: 0.1, usual: 0.17, heavy: 0.26, tank: 0.2 } as const
/** And a hit, for whoever has a dynamo. */
const HIT = 0.012
const CELL = 0.14
const WAVE_BONUS = 0.05
const WRECK_COST = 0.17
/** Under this, the heartbeat is in trouble. */
export const CHARGE_LOW = 0.3
/** Every time an area is lost, the next try is a little kinder. */
const MERCY = [1, 0.78, 0.6]
/** The gang hears about it: for every power somebody brings, they are this much tougher, and the battery runs down this much faster. */
const ANSWER = { health: 0.09, drain: 0.07 } as const
const START_SPEED = 50
/** This many metres before a gate its signs light up: time to read them, and to get over to the right one. */
const SIGNS_ON = 320
/** Keeps what waits in the gate apart from everything else that is left to chance. */
const OFFERS = 0x51ab7e
/** How many metres away the gang turns up, and how far on they meet the player. The first of them are close from the start. */
const APPEAR = {
  start: { ahead: 26, behind: 16, above: 24, meet: 120 },
  later: { ahead: 185, behind: 58, above: 55, meet: 170 },
} as const
const START_SECONDS = 0.5
const DROP_HEIGHT = 11
/** Heartbeats a minute, with the battery full and with it empty. */
export const PULSE = { full: 72, empty: 150 } as const
/** Seconds the gate takes to come down once the player is through. */
const GATE_SECONDS = 0.5
/** Anyone this far ahead at the gate has already gone. */
const GONE = 12
/** Real seconds between the end of one wave and the start of the next, so that nobody misses either of them. */
const BREATHER = 0.9
const RANKS: ReadonlyArray<readonly [least: number, rank: Rank]> = [[92, 'S+'], [80, 'S'], [62, 'A'], [42, 'B'], [0, 'C']]
const BONUS: Record<GateBonus, number> = { charge: 5000, clean: 4000, everyone: 4000 }

/** How tight the heart is squeezed at this point of a beat, from 0 to 1: a hard thump, and a softer one right after it. */
export function throb(pulse: number): number {
  const second = pulse - 0.26
  return Math.max(Math.exp(-pulse * 9), second > 0 ? 0.62 * Math.exp(-second * 9) : 0)
}

/**
 * One area of the story. The heart in the box beats for as long as its battery lasts.
 * Knocking out the gang keeps it charged, so running away is never the answer.
 */
export class Delivery implements Goal {
  readonly kind = 'delivery'
  readonly area: Area
  readonly arrival?: Arrival
  readonly lineup: ReadonlyArray<readonly Fighter[]>
  /** 0 to 1. */
  charge = 1
  /** How long ago the heart last beat, from 0 to 1 beats. */
  pulse = 0
  /** How far the gate at the end has come down, from 0 to 1. */
  shut = 0
  /** Waves sent so far. */
  wave = 0
  wrecks = 0
  won = false
  /** The powers that wait in the gate, from left to right. The last road has none, because it ends at a door. */
  offer: readonly PowerId[] = []
  /** True from the moment the signs light up. */
  offering = false
  /** The one the player rode through. */
  picked: PowerId | null = null
  stats: DeliveryStats | null = null
  private readonly mercy: number
  private readonly due: { entrance: Entrance; wait: number }[] = []
  private cleared = 0
  /** Real seconds until the next wave may come. */
  private breather = 0
  private low = false
  private backupSent = false

  constructor(area: Area, losses = 0) {
    this.area = area
    this.arrival = area.arrival
    this.lineup = area.waves.map(({ foes, backup = [] }) => [...foes, ...backup].map(({ foe }) => foe))
    this.mercy = MERCY[Math.min(losses, MERCY.length - 1)]
  }

  get lost(): boolean {
    return this.stats !== null && !this.won
  }

  /** The last road ends at a door, and every other one leads on to the next. */
  get ridesOn(): boolean {
    return this.won && !this.arrival
  }

  /** The wave on the road now, or the first one before it arrives. */
  get current(): Wave {
    return this.area.waves[Math.max(0, this.wave - 1)]
  }

  /** Everyone this area can send, for the scoreboard. */
  get size(): number {
    return this.lineup.flat().length
  }

  /** Still to beat in this wave: everyone on the road, and then whoever is on the way. */
  left(race: Race): readonly Fighter[] {
    return [...race.rivals.flatMap(({ state, profile }) => (state === 'down' ? [] : profile)), ...this.due.map(({ entrance }) => entrance.foe)]
  }

  setUp(race: Race): void {
    if (!this.arrival) this.offer = offerFor(race.powers, new Rng(race.seed ^ OFFERS))
    race.traffic.crowd = this.current.crowd
    Object.assign(race.player, { s: TRACK_START + 15, x: LANES[1], v: START_SPEED })
    if (!race.waits) race.begin()
  }

  attackers(): number {
    return this.current.attackers
  }

  step(race: Race, dt: number): void {
    const { player, track } = race
    if (!race.takedown) this.drain(race, this.area.drain * answer(race, ANSWER.drain) * dt)
    if (this.charge <= 0) {
      this.end(race, false)
      return
    }
    this.checkWave(race, dt)
    this.admit(race, dt)
    const ahead = track.course.length - player.s
    if (ahead < SIGNS_ON && !this.offering && this.offer.length > 0) {
      this.offering = true
      race.emit({ type: 'offer' })
    }
    if (ahead <= 0) this.end(race, true)
  }

  tick(race: Race, dt: number): void {
    if (this.charge > 0) this.beat(race, dt)
    if (this.won) this.shutGate(race, dt)
  }

  private beat(race: Race, dt: number): void {
    this.pulse += (lerp(PULSE.empty, PULSE.full, this.charge) / 60) * dt
    if (this.pulse < 1) return
    this.pulse -= 1
    race.emit({ type: 'beat' })
  }

  /** The gate comes down behind the player, on top of anyone who tries to follow. */
  private shutGate(race: Race, dt: number): void {
    const { player, rivals, track: { course: { length } } } = race
    if (this.shut < 1) {
      this.shut = Math.min(1, this.shut + dt / GATE_SECONDS)
      if (this.shut === 1) race.emit({ type: 'gateShut' })
    }
    for (const rival of rivals) {
      if (rival.state === 'down') continue
      if (rival.s > player.s + GONE) {
        if (rival.mode !== 'escape') setMode(rival, 'escape')
      } else if (rival.s + rival.body.halfLength > length) race.knockOut(rival, 'gate', sideOf(rival.x))
    }
  }

  hear(race: Race, event: RaceEvent): void {
    if (event.type === 'knockout') this.recharge(race, gainFor(race.rivals[event.rider - 1]), 'knockout')
    else if (event.type === 'pickup' && event.kind === 'cell') this.recharge(race, CELL, 'cell')
    else if (event.type === 'wreck') {
      this.wrecks += 1
      this.drain(race, WRECK_COST)
    } else if (event.type === 'hit' && event.attacker === PLAYER_ID && race.powers.has('dynamo')) this.recharge(race, HIT, 'dynamo')
    else if (event.type === 'tankBurst') {
      this.recharge(race, GAIN.tank, 'tank')
      if (event.left <= 2) this.sendBackup()
    }
  }

  private drain(race: Race, amount: number): void {
    this.charge = clamp01(this.charge - amount * this.mercy)
    if (this.charge > CHARGE_LOW) this.low = false
    else if (!this.low) {
      this.low = true
      race.emit({ type: 'chargeLow' })
    }
  }

  private recharge(race: Race, amount: number, from: ChargeSource): void {
    if (race.phase !== 'racing') return
    this.charge = clamp01(this.charge + amount)
    race.emit({ type: 'charge', amount, from })
  }

  private checkWave(race: Race, dt: number): void {
    const { waves } = this.area
    const clear = this.left(race).length === 0
    this.breather -= dt / race.pace
    if (clear && this.wave > this.cleared) {
      this.cleared = this.wave
      this.breather = BREATHER
      race.emit({ type: 'waveCleared', number: this.wave })
      this.recharge(race, WAVE_BONUS, 'wave')
    }
    // A takedown has the stage to itself. Whoever comes next has to wait for the end of it.
    if (this.wave >= waves.length || race.takedown || this.breather > 0) return
    const next = waves[this.wave]
    const { s } = race.player
    if (s < next.from || (s < next.at && !clear)) return
    this.wave += 1
    this.backupSent = false
    race.traffic.crowd = next.crowd
    this.call(next.foes)
    race.emit({ type: 'wave', number: this.wave })
  }

  private call(entrances: readonly Entrance[]): void {
    this.due.push(...entrances.map((entrance) => ({ entrance, wait: entrance.after ?? 0 })))
  }

  private sendBackup(): void {
    if (this.backupSent) return
    this.backupSent = true
    this.call(this.current.backup ?? [])
  }

  /** Lets in everyone whose time has come. */
  private admit(race: Race, dt: number): void {
    for (let i = 0; i < this.due.length; i += 1) {
      const next = this.due[i]
      next.wait -= dt
      if (next.wait > 0 || race.player.state === 'down') continue
      this.due.splice(i, 1)
      i -= 1
      enter(race, next.entrance, this.area.tempo)
    }
  }

  private end(race: Race, won: boolean): void {
    const { knockouts } = race
    this.won = won
    if (won) {
      this.reward(race, 'charge', this.charge)
      if (this.wrecks === 0) this.reward(race, 'clean')
      if (knockouts >= this.size) this.reward(race, 'everyone')
      this.pick(race)
    }
    const merit = (knockouts / this.size) * 55 + this.charge * 20 + Math.max(0, 25 - this.wrecks * 12)
    const [, rank] = RANKS.find(([least]) => merit >= least) ?? RANKS[RANKS.length - 1]
    this.stats = { ...race.finish(), rank: won ? rank : 'C', foes: this.size, wrecks: this.wrecks, charge: this.charge }
  }

  private pick(race: Race): void {
    if (this.offer.length === 0) return
    this.picked = this.offer[wayAt(race.player.x)]
    race.emit({ type: 'power', id: this.picked })
  }

  private reward(race: Race, bonus: GateBonus, share = 1): void {
    const score = Math.round(BONUS[bonus] * share)
    race.score.steady(score)
    race.emit({ type: 'gateBonus', bonus, score })
  }
}

/** How many times over something is what it would be for somebody without any powers. */
const answer = ({ powers: { owned } }: Race, each: number): number => 1 + each * owned.length

function gainFor({ profile, body }: Rival): number {
  return isHeavy(body) ? GAIN.heavy : profile.minor ? GAIN.minor : GAIN.usual
}

/** Puts one of the gang on the road. */
function enter(race: Race, { foe, from, x }: Entrance, tempo: number): void {
  const { player, track } = race
  const starting = race.time < START_SECONDS
  const appear = APPEAR[starting ? 'start' : 'later']
  const rival = race.addRival({ ...foe, health: foe.health * answer(race, ANSWER.health), tell: foe.tell * tempo, rest: foe.rest * tempo }, { meetAt: player.s + appear.meet, leaveAt: Infinity, spacing: 4, hunts: true })
  const spread = race.rivals.filter((other) => other.state !== 'down').length * 7
  const behind = from === 'behind'
  rival.s = behind ? player.s - appear.behind - spread : Math.min(player.s + appear[from] + spread, track.end - 200)
  rival.x = Math.max(-rival.body.edge, Math.min(rival.body.edge, x ?? LANES[rival.id % LANES.length]))
  rival.v = behind ? player.v + 14 : from === 'above' ? player.v + 2 : starting ? player.v : 30
  if (behind) setMode(rival, 'chase')
  if (from === 'above') {
    rival.h = DROP_HEIGHT
    rival.airborne = true
    rival.meeting.meetAt = player.s
  }
  race.emit({ type: 'joined', rider: rival.id })
}
