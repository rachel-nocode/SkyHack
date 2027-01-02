import { SKY_AWAY } from './atmosphere'

/** Overdrive lasts this many beats of the music. */
export const BEATS = 16
/** The colours rush back in from this far away at most, in this many seconds. */
const RETURN = { from: 1500, seconds: 0.5 } as const

/** The cold runs out over the road slowly enough to see, and then over the whole city. Metres after so many seconds. */
const spread = (t: number): number => t * (90 + t * (500 + t * 2600))

/**
 * In the last bar the sky gets its colours back twice, so nobody is surprised when it ends. Not on every beat: that
 * plus one explosion is more flashing than people with epilepsy can take. Metres.
 */
function horizon(meter: number): number {
  const halves = (meter * BEATS) / 2
  return halves > 2 ? Infinity : SKY_AWAY * (1.25 - 0.45 * (halves % 1) ** 2)
}

/**
 * How far the world has turned to cold steel around the player. It goes on from where it is when somebody switches
 * overdrive on and off quickly. If it jumped, the whole sky would flash.
 */
export class ColdWave {
  /** Metres. */
  reach = 0
  private on = false
  private since = Infinity
  private from = 0

  turn(on: boolean): void {
    this.on = on
    this.since = 0
    this.from = Math.min(this.reach, RETURN.from)
  }

  /** Takes what is left of overdrive, from 0 to 1, and real seconds. */
  update(meter: number, dt: number): void {
    this.since += dt
    this.reach = this.on
      ? Math.min(Math.max(this.from, spread(this.since)), horizon(meter))
      : this.from * Math.max(0, 1 - this.since / RETURN.seconds) ** 3
  }

  clear(): void {
    this.on = false
    this.reach = 0
    this.from = 0
  }
}
