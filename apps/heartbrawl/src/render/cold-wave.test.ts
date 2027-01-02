import { describe, expect, it } from 'vitest'
import { FlashCounter } from '../../dev/flashes'
import { Overdrive } from '../sim/overdrive'
import { SKY_AWAY } from './atmosphere'
import { ColdWave } from './cold-wave'
import { Dazzle } from './dazzle'
import { WhiteOut } from './white-out'

const STEP = 1 / 64

/** Lights overdrive for so many seconds and puts it out again. Gives how far the cold reaches after that, step by step. */
function putOutAfter(seconds: number): number[] {
  const wave = new ColdWave()
  wave.turn(true)
  for (let t = 0; t < seconds; t += STEP) wave.update(1, STEP)
  const before = wave.reach
  wave.turn(false)
  return [before, ...Array.from({ length: 40 }, () => {
    wave.update(1, STEP)
    return wave.reach
  })]
}

describe('the cold that overdrive sends out', () => {
  it.each([0.1, 0.45, 1, 3])('only ever shrinks once it was put out after %s seconds, and then it is gone', (seconds) => {
    const reach = putOutAfter(seconds)
    reach.slice(1).forEach((metres, i) => expect(metres).toBeLessThanOrEqual(reach[i]))
    expect(reach.at(-1)).toBe(0)
  })

  it('goes on from where it is when it is lit again at once', () => {
    const wave = new ColdWave()
    wave.turn(true)
    for (let t = 0; t < 1; t += STEP) wave.update(1, STEP)
    wave.turn(false)
    for (let t = 0; t < 0.1; t += STEP) wave.update(1, STEP)
    const left = wave.reach
    wave.turn(true)
    wave.update(1, STEP)
    expect(left).toBeGreaterThan(100)
    expect(wave.reach).toBe(left)
  })

  it('never makes the sky flash more than three times in a second, however fast somebody hammers the button', () => {
    const [overdrive, wave, dazzle, counter] = [new Overdrive(), new ColdWave(), new Dazzle(), new FlashCounter()]
    const white = new WhiteOut(dazzle)
    overdrive.meter = 1
    let [most, switched] = [0, 0]
    for (let i = 0; i < 64 * 12; i += 1) {
      if (overdrive.tap() || overdrive.tick(STEP)) {
        switched += 1
        wave.turn(overdrive.on)
        if (overdrive.on) white.flash(0.25)
      }
      wave.update(overdrive.meter, STEP)
      white.update(STEP)
      dazzle.update(STEP)
      const sky = wave.reach > SKY_AWAY ? 0.25 : 0.5
      most = Math.max(most, counter.see(sky + (1 - sky) * white.light, i * STEP))
    }
    expect(switched).toBeGreaterThan(10)
    expect(most).toBeLessThanOrEqual(3)
  })
})
