import { describe, expect, it } from 'vitest'
import { Rng } from '../sim/rng'
import { CrowdMeter } from './crowd-ear'

const EVERY = 0.1
const rng = new Rng(3)
/** A moment of a hall this loud, in decibels below the loudest a microphone can hear. */
const hall = (decibels: number) => Float32Array.from({ length: 2048 }, () => rng.range(-1, 1) * 10 ** (decibels / 20) * Math.sqrt(3))

/** What the meter says after this many seconds of the same noise. */
function after(meter: CrowdMeter, decibels: number, seconds: number): number {
  let loudness = 0
  for (let t = 0; t < seconds; t += EVERY) loudness = meter.hear(hall(decibels), EVERY)
  return loudness
}

describe('listening to the crowd', () => {
  it('hears nothing in an empty room', () => {
    expect(new CrowdMeter().hear(new Float32Array(2048), EVERY)).toBe(0)
  })

  it('ignores a busy hall, however loud it is', () => {
    expect(after(new CrowdMeter(), -14, 5)).toBe(0)
  })

  it('knows a cheer from the usual noise, at once and for as long as it lasts', () => {
    const meter = new CrowdMeter()
    after(meter, -45, 5)
    expect(after(meter, -22, 0.4)).toBeGreaterThan(0.7)
    expect(after(meter, -22, 10)).toBeGreaterThan(0.4)
  })

  it('gives more for a louder cheer', () => {
    const cheered = (decibels: number) => {
      const meter = new CrowdMeter()
      after(meter, -45, 5)
      return after(meter, decibels, 1)
    }
    expect(cheered(-28)).toBeGreaterThan(cheered(-36) + 0.2)
  })

  it('calms down with the crowd', () => {
    const meter = new CrowdMeter()
    after(meter, -45, 5)
    after(meter, -22, 3)
    expect(after(meter, -45, 1.5)).toBeLessThan(0.01)
  })
})
