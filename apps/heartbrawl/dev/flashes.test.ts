import { describe, expect, it } from 'vitest'
import { FlashCounter, quarters, type Kind } from './flashes'

/** The most flashes in any one second of a light, looked at 32 times a second for three seconds. */
function most(light: (time: number) => number, kind?: Kind): number {
  const counter = new FlashCounter(kind)
  return Math.max(...Array.from({ length: 96 }, (_, i) => counter.see(light(i / 32), i / 32)))
}

describe('counting flashes', () => {
  it('counts a light that goes on and off', () => {
    expect(most((time) => (time * 4) % 1 < 0.5 ? 0.6 : 0.2)).toBe(4)
  })

  it('leaves out what hardly changes, and what only gets brighter', () => {
    expect(most((time) => (time * 4) % 1 < 0.5 ? 0.35 : 0.3)).toBe(0)
    expect(most((time) => time / 3)).toBe(0.5)
  })

  it('leaves out what is glaring white anyway', () => {
    expect(most((time) => (time * 4) % 1 < 0.5 ? 1 : 0.85)).toBe(0)
  })

  it('counts a red that is too dark to count as a light', () => {
    const red = (time: number) => (time * 4) % 1 < 0.5 ? 0.08 : 0
    expect(most(red, 'red')).toBe(4)
    expect(most(red)).toBe(0)
  })
})

describe('looking at quarters of a picture', () => {
  const [width, height] = [12, 8]
  const picture = (lit: (x: number, y: number) => boolean, color = [255, 255, 255, 255]) => Uint8Array.from({ length: width * height * 4 }, (_, i) => {
    const pixel = Math.floor(i / 4)
    return lit(pixel % width, Math.floor(pixel / width)) ? color[i % 4] : 0
  })

  it('finds light in the middle, where the four corners meet', () => {
    const middle = picture((x, y) => x >= 3 && x < 9 && y >= 2 && y < 6)
    expect(Math.max(...quarters(middle, width, height).light)).toBeGreaterThan(0.6)
  })

  it('sees all white as 1 and all black as 0', () => {
    for (const light of quarters(picture(() => true), width, height).light) expect(light).toBeCloseTo(1)
    for (const light of quarters(picture(() => false), width, height).light) expect(light).toBe(0)
  })

  it('tells strong red from orange, pink and white', () => {
    const redIn = (...color: number[]) => quarters(picture(() => true, [...color, 255]), width, height).red[0]
    expect(redIn(255, 0, 0)).toBeCloseTo(1)
    expect(redIn(200, 40, 30)).toBeGreaterThan(0.4)
    for (const color of [[255, 160, 40], [255, 110, 190], [255, 255, 255], [0, 0, 0]]) expect(redIn(...color)).toBe(0)
  })
})
