import { expect, test } from 'vitest'
import { FramePacer } from './frame-pacer'

/** Plays for a while on a device that needs `cost` seconds to draw a full picture, and never goes faster than `fastest`. */
function play(pacer: FramePacer, { cost, fastest = 1 / 60, seconds }: { cost: number; fastest?: number; seconds: number }) {
  const frameTime = () => Math.max(fastest, cost * pacer.scale ** 2)
  for (let time = 0; time < seconds; time += frameTime()) pacer.note(frameTime())
  return { scale: pacer.scale, rate: Math.round(1 / frameTime()) }
}

test('a slow device gets fewer pixels, until it is smooth', () => {
  const { scale, rate } = play(new FramePacer(), { cost: 1 / 30, seconds: 20 })
  expect(scale).toBeLessThan(0.85)
  expect(rate).toBeGreaterThan(47)
})

test('never too few, even where that is not enough', () => {
  const pacer = new FramePacer()
  expect(play(pacer, { cost: 1 / 5, seconds: 60 }).scale).toBe(0.5)
  expect(pacer.struggling).toBe(true)
})

test('a slow start is forgiven', () => {
  const pacer = new FramePacer()
  play(pacer, { cost: 0, fastest: 1 / 20, seconds: 10 })
  expect(play(pacer, { cost: 1 / 70, seconds: 30 }).scale).toBe(1)
})

test('a battery saver that stops at 30 pictures a second does not make them blurry', () => {
  const pacer = new FramePacer()
  expect(play(pacer, { cost: 1 / 70, fastest: 1 / 30, seconds: 10 }).scale).toBe(1)
  expect(play(pacer, { cost: 1 / 70, fastest: 1 / 30, seconds: 60 }).scale).toBe(1)
  expect(pacer.struggling).toBe(false)
})

test('it aims high again once the battery saver is off', () => {
  const pacer = new FramePacer()
  play(pacer, { cost: 1 / 40, fastest: 1 / 30, seconds: 20 })
  expect(play(pacer, { cost: 1 / 40, seconds: 20 }).rate).toBeGreaterThan(47)
})

test('it settles down instead of see-sawing', () => {
  const pacer = new FramePacer()
  const minute = 60 * 60
  let late = 0
  // A device that is smooth up to 70% of the pixels, and slow above that. Played for ten minutes.
  for (let i = 0; i < 10 * minute; i += 1) if (pacer.note(pacer.scale > 0.7 ? 1 / 40 : 1 / 60) && i > 5 * minute) late += 1
  expect(pacer.scale).toBeLessThanOrEqual(0.77)
  expect(late).toBeLessThan(5)
})

test('a tab waking up is not mistaken for a slow device', () => {
  const pacer = new FramePacer()
  for (let i = 0; i < 200; i += 1) pacer.note(5)
  expect(pacer.scale).toBe(1)
})
