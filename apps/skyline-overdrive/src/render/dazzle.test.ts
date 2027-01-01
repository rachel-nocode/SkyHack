import { describe, expect, it } from 'vitest'
import { FlashCounter } from '../../dev/flashes'
import { Dazzle } from './dazzle'

const STEP = 1 / 64

describe('lights that could dazzle', () => {
  it('lets the first one shine in full, and one right after it less', () => {
    const dazzle = new Dazzle()
    expect(dazzle.next()).toBe(1)
    dazzle.update(0.3)
    expect(dazzle.rested).toBe(false)
    expect(dazzle.next()).toBeLessThan(0.1)
    dazzle.update(1.2)
    expect(dazzle.rested).toBe(true)
    expect(dazzle.next()).toBe(1)
  })

  it.each([0.12, 0.2, 0.3, 0.45])('keeps explosions every %s seconds from flashing more than three times in a second', (every) => {
    const [dazzle, counter] = [new Dazzle(), new FlashCounter()]
    let [light, until, most] = [0, 0, 0]
    for (let i = 0; i < 64 * 5; i += 1) {
      until -= STEP
      if (until <= 0) {
        until = every
        light = Math.max(light, 0.45 * dazzle.next())
      }
      dazzle.update(STEP)
      light *= 0.85
      most = Math.max(most, counter.see(0.2 + light, i * STEP))
    }
    expect(most).toBeLessThanOrEqual(3)
  })

  it.each([0.15, 0.25, 0.36, 0.44, 0.6])('keeps hits every %s seconds within the limit too, with an explosion now and then', (every) => {
    const [dazzle, counter] = [new Dazzle(), new FlashCounter()]
    let [light, until, most, full] = [0, 0, 0, 0]
    for (let i = 0; i < 64 * 20; i += 1) {
      until -= STEP
      if (until <= 0) {
        until = every
        const share = dazzle.glint()
        if (share === 1) full += 1
        light = Math.max(light, 0.3 * share)
      }
      if (i % 90 === 70) light = Math.max(light, 0.6 * dazzle.next())
      dazzle.update(STEP)
      light *= 0.8
      most = Math.max(most, counter.see(0.2 + light, i * STEP))
    }
    expect(most).toBeLessThanOrEqual(3)
    expect(full).toBeGreaterThan(18)
  })

  it('takes two hits at the same moment for one', () => {
    const dazzle = new Dazzle()
    const both = () => [dazzle.glint(), dazzle.glint()]
    expect(both()).toEqual([1, 1])
    dazzle.update(0.5)
    expect(both()).toEqual([1, 1])
    dazzle.update(0.3)
    expect(Math.max(...both())).toBeLessThan(0.3)
    expect(dazzle.next()).toBe(1)
    // Sparks from an explosion that had to hold back hold back too.
    dazzle.update(1.2)
    dazzle.next()
    dazzle.update(0.3)
    expect(dazzle.next()).toBeLessThan(0.1)
    expect(dazzle.glint()).toBeLessThan(0.1)
  })

  it('leaves lights alone that are far away', () => {
    const dazzle = new Dazzle()
    dazzle.update(STEP, 1000)
    const hits = (s: number) => Array.from({ length: 4 }, () => {
      dazzle.update(0.2)
      return dazzle.glint(s)
    })
    expect(hits(1200)).toEqual([1, 1, 1, 1])
    expect(hits(1010)).toEqual([1, 1, 0.25, 0.25])
  })
})
