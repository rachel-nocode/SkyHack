import { clamp01, damp } from './math'
import type { Move } from './moves'

/** Seconds it lasts: four bars of the music, to the hundredth. */
export const OVERDRIVE_SECONDS = 6.575
/** Everyone this near, in metres along the road, is knocked off balance when it starts. */
export const OVERDRIVE_BLAST = 16
/** Everything stylish counts this many times over. */
export const OVERDRIVE_POINTS = 2
/** How fast the rest of the world runs meanwhile. The player's own moves keep their usual speed. */
const WORLD = 0.42
/** How quickly time slides into it and out of it. */
const EASE = 11
/** What a crowd at the top of its voice adds every second. */
const CHEER = 0.05

/** Anything stylish fills the meter. In a long chain the points count for more, so it fills up faster too. */
const worth = (points: number): number => Math.min(0.25, 0.01 + points / 6000)

/** It is 'ending' for the last of its four bars. */
export type OverdriveState = 'filling' | 'ready' | 'on' | 'ending'

/** What every swing turns into: it reaches everyone around, and sends them flying. */
export const supercharged = (move: Move): Move => ({
  ...move,
  reach: move.reach + 1.4,
  depth: move.depth + 1.8,
  damage: move.damage * 2.5,
  shove: move.shove * 1.7,
  heavy: true,
  bothSides: true,
})

/** A meter that stylish riding fills. Once it is full, the player can slow down everything but themself. */
export class Overdrive {
  /** 0 to 1. While it is on, this is what is left of it. */
  meter = 0
  /** How fast the world runs, from WORLD to 1. */
  world = 1
  uses = 0
  private left = 0

  get on(): boolean {
    return this.left > 0
  }

  get ready(): boolean {
    return this.meter >= 1 && !this.on
  }

  get state(): OverdriveState {
    if (this.on) return this.left < OVERDRIVE_SECONDS / 4 ? 'ending' : 'on'
    return this.ready ? 'ready' : 'filling'
  }

  /** How much faster the player is than everyone else. */
  get quick(): number {
    return 1 / this.world
  }

  /** Points for style count towards the next one. True when that fills it up. */
  reward(points: number): boolean {
    return this.fill(worth(points))
  }

  /** So does the noise a crowd makes, from 0 to 1. True when that fills it up. */
  cheer(loudness: number, realDt: number): boolean {
    return this.fill(clamp01(loudness) * CHEER * realDt)
  }

  /** True if it was ready to go. */
  start(): boolean {
    if (!this.ready) return false
    this.left = OVERDRIVE_SECONDS
    this.uses += 1
    return true
  }

  /** Cuts it short. True if it was on. */
  stop(): boolean {
    const was = this.on
    if (was) {
      this.left = 0
      this.meter = 0
    }
    return was
  }

  /** Takes real seconds, because the music does not slow down either. True on the step it runs out. */
  tick(realDt: number): boolean {
    const was = this.on
    if (was) {
      this.left = Math.max(0, this.left - realDt)
      this.meter = this.left / OVERDRIVE_SECONDS
    }
    this.world = damp(this.world, this.on ? WORLD : 1, EASE, realDt)
    if (!this.on && this.world > 0.995) this.world = 1
    return was && !this.on
  }

  private fill(amount: number): boolean {
    if (this.on || this.ready) return false
    this.meter = clamp01(this.meter + amount)
    return this.ready
  }
}
