import { clamp01, damp, TAU } from '../sim/math'
import type { Attack, Side } from '../sim/rider'

/** How often the lights blink in a second. */
const BLINKS = 2.5
/** How red the road is right at the start, so that nobody has to wait for the warning. */
const AT_ONCE = 0.35

/**
 * What a car or a truck shows before it swings: its lights blink, and the road turns red on that side.
 * The red grows steadily and never blinks. It covers a big part of the picture, where flashing more than
 * three times in a second could harm people with epilepsy.
 */
export class Warning {
  /** 0 to 1, how bright the lights are. */
  lights = 0
  /** 0 to 1, how red the road is. */
  road = 0
  side: Side = 1

  update(attack: Attack | null, dt: number): void {
    const { time, move: { windup, active } } = attack ?? OVER
    this.side = attack?.side ?? this.side
    this.lights = time < windup ? 0.5 + 0.5 * Math.cos(time * BLINKS * TAU) : damp(this.lights, 0, 12, dt)
    const swings = time < windup + active
    this.road = damp(this.road, swings ? AT_ONCE + (1 - AT_ONCE) * clamp01(time / windup) : 0, swings ? 14 : 6, dt)
  }

  clear(): void {
    this.lights = 0
    this.road = 0
  }
}

const OVER = { time: 0, move: { windup: 0, active: 0 } }
