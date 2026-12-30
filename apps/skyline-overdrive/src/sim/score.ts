import { FIELD_SIZE } from './roster'

export type Rank = 'S+' | 'S' | 'A' | 'B' | 'C'

const CHAIN_TIME = 5
const MAX_MULTIPLIER = 8

export const POINTS = {
  hit: 60,
  heavy: 120,
  counter: 300,
  trafficBonus: 700,
  edgeBonus: 400,
  nearMiss: 150,
  smash: 200,
  airSecond: 250,
  metre: 1.2,
  secondSaved: 120,
} as const

const PLACE_BONUS = [6000, 4200, 3000, 2200, 1500, 900, 400, 0]
const PAR_SECONDS = 110

/** Keeps the total and the chain. Anything stylish keeps the chain alive. */
export class ScoreKeeper {
  total = 0
  chain = 0
  bestChain = 0
  timer = 0
  /** How many times over everything stylish counts right now, on top of the chain. */
  boost = 1

  get multiplier(): number {
    return this.boost * Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.chain / 2) * 0.5)
  }

  /** Share of the chain window left, for the HUD. */
  get heat(): number {
    return this.chain > 0 ? this.timer / CHAIN_TIME : 0
  }

  step(dt: number): void {
    if (this.chain === 0) return
    this.timer -= dt
    if (this.timer <= 0) this.chain = 0
  }

  /** Adds stylish points: multiplied, and extends the chain. */
  style(points: number): number {
    this.chain += 1
    this.bestChain = Math.max(this.bestChain, this.chain)
    this.timer = CHAIN_TIME
    const earned = Math.round(points * this.multiplier)
    this.total += earned
    return earned
  }

  /** Adds plain points, for distance and bonuses. */
  steady(points: number): void {
    this.total += points
  }

  soften(): void {
    this.chain = Math.floor(this.chain / 2)
  }

  reset(): void {
    this.chain = 0
  }

  finish(place: number, seconds: number): void {
    this.total += PLACE_BONUS[place - 1] ?? 0
    this.total += Math.max(0, PAR_SECONDS - seconds) * POINTS.secondSaved
  }
}

export function rankFor(score: number, place: number): Rank {
  if (place === 1 && score >= 100000) return 'S+'
  if (place === 1 && score >= 60000) return 'S'
  if (place <= 3 && score >= 35000) return 'A'
  if (place <= FIELD_SIZE - 2 && score >= 20000) return 'B'
  return 'C'
}
