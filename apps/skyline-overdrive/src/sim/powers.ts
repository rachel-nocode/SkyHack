import { isHeavy } from './bodies'
import { clamp, damp, sideOf } from './math'
import { KICK, type Move } from './moves'
import type { Pickup, Race } from './race'
import { extraLength, extraWidth, type AttackKind, type Rider, type Side } from './rider'
import type { Rival } from './rival'
import type { Rng } from './rng'
import { POINTS } from './score'
import { ROAD_HALF_WIDTH } from './track'

/** The three ways through a gate, from left to right: hit harder, ride harder, live longer. */
export const WAYS = ['fists', 'bike', 'heart'] as const
export type Way = (typeof WAYS)[number]

export type PowerId = 'arm' | 'wire' | 'boots' | 'ram' | 'spikes' | 'fuse' | 'guard' | 'dynamo' | 'magnet'

export interface Power {
  way: Way
  name: string
  /** What it does, in six words at the most. */
  note: string
}

/** Everything that can wait in a gate. */
export const POWERS: Record<PowerId, Power> = {
  arm: { way: 'fists', name: 'Long arm', note: 'Hit them from further away' },
  wire: { way: 'fists', name: 'Live wire', note: 'Hits jump to the next rider' },
  boots: { way: 'fists', name: 'Steel boots', note: 'One kick sends them flying' },
  ram: { way: 'bike', name: 'Battering ram', note: 'Nitro smashes whatever is ahead' },
  spikes: { way: 'bike', name: 'Wheel spikes', note: 'Bumping into them hurts them' },
  fuse: { way: 'bike', name: 'Quick fuse', note: 'The flame fills twice as fast' },
  guard: { way: 'heart', name: 'Second chance', note: 'Your first crash does not count' },
  dynamo: { way: 'heart', name: 'Dynamo', note: 'Every hit charges the heart' },
  magnet: { way: 'heart', name: 'Magnet', note: 'Everything close by flies to you' },
}
export const POWER_IDS = Object.keys(POWERS) as PowerId[]

/** What touching the player does to a rival, and how near is near enough: sideways and lengthways, in metres. */
interface Touch {
  damage: number
  shove: number
  /** Seconds off balance, for whoever is on two wheels. */
  dazed: number
  wide: number
  long: number
  /** Seconds until it can hurt somebody again. */
  again: number
}

const RAM: Touch = { damage: 36, shove: 15, dazed: 0.7, wide: 1.4, long: 2.4, again: 0.6 }
const SPIKES: Touch = { damage: 16, shove: 7, dazed: 0.35, wide: 1.25, long: 1.9, again: 0.7 }
/** Anyone on four wheels or more only feels this share of it. */
const THICK = 0.5
/** Nitro that a car costs whoever has a ram, on top of the usual. */
export const RAM_TOLL = 0.12
/** The share of a hit that jumps on, and how far, in metres along the road. */
const ARC = { share: 0.6, reach: 20, dazed: 0.45 } as const
/** What is left of the player after a crash that did not count, and how long nothing can touch them. */
const SPARED = { health: 50, safe: 1.8 } as const
/** Where things start to fly to the player, in metres along the road and across it, and how fast they come. */
export const PULL = { ahead: 40, behind: 4, across: 4.2, rate: 8 } as const
const LONGER = 1.5
const BOOT: Move = { ...KICK, reach: 3, depth: 3, damage: 30, shove: 24, heavy: true }

/** What a rider has picked at the gates so far, and everything it does. */
export class Powers {
  readonly owned: readonly PowerId[]
  /** True while there is a crash left that does not count. */
  guarded: boolean
  private rest = 0

  constructor(owned: readonly PowerId[] = []) {
    this.owned = owned
    this.guarded = this.has('guard')
  }

  has(id: PowerId): boolean {
    return this.owned.includes(id)
  }

  /** What becomes of the player's own swings and kicks. */
  forge(move: Move, kind: AttackKind): Move {
    const made = kind === 'kick' && this.has('boots') ? BOOT : move
    return this.has('arm') ? { ...made, reach: made.reach + LONGER, depth: made.depth + LONGER } : made
  }

  /** How many times over everything stylish counts for the flame. */
  get spark(): number {
    return this.has('fuse') ? 2 : 1
  }

  /** True while cars are not in the way, but fly out of it. */
  smashes({ boosting }: Race): boolean {
    return boosting && this.has('ram')
  }

  step(race: Race, dt: number): void {
    this.rest -= dt
    if (race.player.state === 'down') return
    if (this.has('magnet')) this.pull(race, dt)
    const touch = this.smashes(race) ? RAM : this.has('spikes') ? SPIKES : null
    if (touch && this.rest <= 0 && race.phase === 'racing') this.touch(race, touch)
  }

  /** Whoever is next to the one who was hit gets a part of it too. */
  passOn(race: Race, from: Rival, damage: number, side: Side): void {
    if (!this.has('wire')) return
    const away = ({ s }: Rival) => Math.abs(s - from.s)
    const near = race.rivals.filter((rival) => rival !== from && rival.state !== 'down' && away(rival) < ARC.reach)
    if (near.length === 0) return
    const next = near.reduce((best, rival) => (away(rival) < away(best) ? rival : best))
    race.emit({ type: 'arc', from: from.id, to: next.id })
    if (!isHeavy(next.body)) race.daze(next, ARC.dazed)
    race.hurtRival(next, damage * ARC.share, 'shock', side)
  }

  /** True for the one crash that does not count. */
  spare(race: Race, side: Side): boolean {
    if (!this.guarded) return false
    this.guarded = false
    const { player } = race
    Object.assign(player, { health: Math.max(player.health, SPARED.health), safe: SPARED.safe })
    race.slow.start(0.12, 0.22, 0.45)
    race.emit({ type: 'spared', side })
    return true
  }

  private pull({ player, pickups }: Race, dt: number): void {
    for (const pickup of pickups) {
      if (!isPulled(player, pickup)) continue
      pickup.x = damp(pickup.x, player.x, PULL.rate, dt)
      pickup.h = damp(pickup.h, player.h, PULL.rate, dt)
    }
  }

  /** Hurts the first rival who is near enough. A rig only feels it at its tanks. */
  private touch(race: Race, { damage, shove, dazed, wide, long, again }: Touch): void {
    const { player } = race
    const hit = race.rivals.find((rival) =>
      rival.state !== 'down' && Math.abs(rival.h - player.h) < rival.body.height &&
      Math.abs(rival.x - player.x) < wide + extraWidth(rival, player) && Math.abs(rival.s - player.s) < long + extraLength(rival, player) &&
      (rival.tanks.length === 0 || race.tankBeside(rival) !== undefined))
    if (!hit) return
    this.rest = again
    const side = sideOf(hit.x - player.x)
    if (!isHeavy(hit.body)) {
      race.daze(hit, dazed)
      hit.vx = side * shove * (1 - hit.weight)
    }
    race.style(POINTS.heavy)
    race.slow.start(0.08, 0.07, 0.1)
    race.emit({ type: 'rammed', rider: hit.id, side, hard: shove === RAM.shove })
    race.hurtRival(hit, isHeavy(hit.body) ? damage * THICK : damage, 'ram', side)
  }
}

/** True for whatever is near enough to fly to a rider with a magnet. */
export function isPulled(rider: Rider, { s, x, taken }: Pickup): boolean {
  const away = s - rider.s
  return !taken && away < PULL.ahead && away > -PULL.behind && Math.abs(x - rider.x) < PULL.across
}

/** Which way somebody riding here is about to take. Everyone is always in one of them. */
export const wayAt = (x: number): number => clamp(Math.floor(((x + ROAD_HALF_WIDTH) / (ROAD_HALF_WIDTH * 2)) * WAYS.length), 0, WAYS.length - 1)

/** The middle of a way, in metres from the middle of the road. */
export const middleOf = (way: number): number => ((way + 0.5) / WAYS.length - 0.5) * ROAD_HALF_WIDTH * 2

/** What waits in the next gate: a new power for each way, or one of another kind once a rider has all of those. */
export function offerFor({ owned }: Powers, rng: Rng): PowerId[] {
  const left = POWER_IDS.filter((id) => !owned.includes(id))
  const take = (fits: (id: PowerId) => boolean) => {
    const choice = left.filter(fits)
    return choice.length === 0 ? undefined : left.splice(left.indexOf(rng.pick(choice)), 1)[0]
  }
  const offer = WAYS.map((way) => take((id) => POWERS[id].way === way))
  return offer.flatMap((id) => id ?? take(() => true) ?? [])
}
