import { AREAS } from '../sim/areas'
import type { DeliveryStats } from '../sim/delivery'
import { recall, remember } from './storage'

/** What is worth remembering about an area once its gate has closed. */
export type Cleared = Pick<DeliveryStats, 'rank' | 'score' | 'knockouts' | 'wrecks' | 'seconds'>

/** How far someone has got with the story on this machine. */
export interface Journey {
  /** The area that comes next. */
  area: number
  /** How often that area was lost in a row. */
  losses: number
  /** The best ride through every area so far, in order. */
  cleared: readonly Cleared[]
}

const KEY = 'journey'
const LAST = AREAS.length - 1

export const newJourney = (): Journey => ({ area: 0, losses: 0, cleared: [] })

/** The furthest area that can be ridden. */
export const reached = ({ cleared }: Journey): number => Math.min(LAST, cleared.length)

export const isLast = (area: number): boolean => area === LAST

/** Through the gate. The better of two rides is the one that counts. */
export function afterWin(journey: Journey, area: number, { rank, score, knockouts, wrecks, seconds }: DeliveryStats): Journey {
  const cleared = [...journey.cleared]
  if (score > (cleared[area]?.score ?? -1)) cleared[area] = { rank, score, knockouts, wrecks, seconds }
  return { area: isLast(area) ? 0 : area + 1, losses: 0, cleared }
}

export function afterLoss(journey: Journey, area: number): Journey {
  return { ...journey, area, losses: lossesIn(journey, area) + 1 }
}

/** Every loss in a row makes the next try at that area a little kinder. */
export const lossesIn = (journey: Journey, area: number): number => (journey.area === area ? journey.losses : 0)

/** Points from all the areas before this one. */
export const pointsBefore = (journey: Journey, area: number): number => totalOf({ ...journey, cleared: journey.cleared.slice(0, area) }).score

/** The whole way added up. */
export function totalOf({ cleared }: Journey): Omit<Cleared, 'rank'> {
  const sum = (of: (ride: Cleared) => number) => cleared.reduce((total, ride) => total + of(ride), 0)
  return { score: sum((ride) => ride.score), knockouts: sum((ride) => ride.knockouts), wrecks: sum((ride) => ride.wrecks), seconds: sum((ride) => ride.seconds) }
}

const isCleared = (value: unknown): value is Cleared => {
  const ride = value as Partial<Cleared> | null
  return typeof ride === 'object' && ride !== null && typeof ride.rank === 'string'
    && [ride.score, ride.knockouts, ride.wrecks, ride.seconds].every(Number.isFinite)
}

export function loadJourney(): Journey {
  const saved = recall<Partial<Journey>>(KEY)
  if (!saved || !Array.isArray(saved.cleared) || !saved.cleared.every(isCleared)) return newJourney()
  const cleared = saved.cleared.slice(0, AREAS.length)
  const { area = 0, losses = 0 } = saved
  const known = Number.isInteger(area) && area >= 0 && area <= Math.min(LAST, cleared.length)
  return { area: known ? area : 0, losses: Number.isInteger(losses) ? Math.max(0, losses) : 0, cleared }
}

export function saveJourney(journey: Journey): void {
  remember(KEY, journey)
}
