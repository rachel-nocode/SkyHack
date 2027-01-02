import { clamp01 } from '../sim/math'

/** Never more lights than this in so many seconds. A bit more than one second, because the end of the one before still counts. */
const MOST = 3
const SPAN = 1.15
/** Lights that go off closer together than this, in seconds, look like one. */
const TOGETHER = 0.1
/** What is left of a light that would be one too many. */
const DIMMED = 0.25
/** Further from the rider than this, in metres along the road, lights are too small to dazzle anybody. */
const REACH = { big: 40, small: 20 } as const

/**
 * Several big lights in one second would be the kind of flashing that harms people with epilepsy. So everything that
 * lights up a big part of the picture asks here first how brightly it may shine, from 0 to 1.
 */
export class Dazzle {
  private readonly lately: { at: number; share: number }[] = []
  private clock = 0
  private big = -Infinity
  /** Where the rider is. */
  private s = 0

  /** True once a second has gone by without a big light. */
  get rested(): boolean {
    return this.clock - this.big >= 1
  }

  /** For white-outs, explosions and lightning. Each one that comes within a second of the last one shines less. */
  next(s = this.s): number {
    if (this.isFar(s, REACH.big)) return 1
    const share = clamp01(this.clock - this.big) ** 2
    this.big = this.clock
    return this.shine(MOST, share)
  }

  /** For smaller ones, like a hit. They always leave room for a big one. */
  glint(s = this.s): number {
    return this.isFar(s, REACH.small) ? 1 : this.shine(MOST - 1, 1)
  }

  private isFar(s: number, reach: number): boolean {
    return Math.abs(s - this.s) > reach
  }

  private shine(most: number, share: number): number {
    const { lately, clock } = this
    while (lately.length > 0 && clock - lately[0].at > SPAN) lately.shift()
    const last = lately.at(-1)
    if (last && clock - last.at < TOGETHER) return Math.min(share, last.share)
    if (lately.length >= most) return Math.min(share, DIMMED)
    lately.push({ at: clock, share })
    return share
  }

  /** Takes real seconds: slow motion doesn't make a flash any slower for the eye. */
  update(dt: number, s = this.s): void {
    this.clock += dt
    this.s = s
  }

  clear(): void {
    this.lately.length = 0
    this.big = -Infinity
  }
}
