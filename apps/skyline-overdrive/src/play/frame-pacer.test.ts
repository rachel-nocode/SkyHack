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

test('a very slow device does not have to wait', () => {
  const pacer = new FramePacer()
  // Six pictures a second, and two seconds later as smooth as it gets.
  expect(play(pacer, { cost: 1 / 6, seconds: 2 })).toEqual({ scale: 0.5, rate: 24 })
})

test('a picture that comes late one time in six is not good enough', () => {
  const pacer = new FramePacer()
  for (let i = 0; i < 80; i += 1) pacer.note(i % 6 === 0 ? 1 / 30 : 1 / 60)
  expect(pacer.scale).toBeLessThan(0.85)
})

test.each([['a hiccup', 0.6], ['a tab waking up', 5]])('%s is not mistaken for a slow device', (_, gap) => {
  const pacer = new FramePacer()
  for (let i = 0; i < 400; i += 1) pacer.note(i % 100 === 99 ? gap : 1 / 60)
  expect(pacer.scale).toBe(1)
})

test('a slow start is forgiven', () => {
  const pacer = new FramePacer()
  play(pacer, { cost: 0, fastest: 1 / 20, seconds: 10 })
  expect(play(pacer, { cost: 1 / 70, seconds: 30 }).scale).toBe(1)
})

test.each([['a battery saver', 1 / 30], ['a 50 Hz television', 1 / 50]])('%s does not make pictures blurry', (_, fastest) => {
  const pacer = new FramePacer()
  expect(play(pacer, { cost: 1 / 70, fastest, seconds: 10 }).scale).toBe(1)
  expect(play(pacer, { cost: 1 / 70, fastest, seconds: 60 }).scale).toBe(1)
  expect(pacer.struggling).toBe(false)
})

test('it aims high again once the battery saver is off', () => {
  const pacer = new FramePacer()
  play(pacer, { cost: 1 / 40, fastest: 1 / 30, seconds: 20 })
  expect(play(pacer, { cost: 1 / 40, seconds: 20 }).rate).toBeGreaterThan(47)
})

test('more pixels only stay while everything is smooth', () => {
  const pacer = new FramePacer()
  play(pacer, { cost: 1 / 40, seconds: 1 })
  const { scale } = pacer
  // From now on, anything bigger makes one picture in ten come too late.
  for (let i = 0; i < 6000; i += 1) pacer.note(pacer.scale > scale && i % 10 === 0 ? 1 / 30 : 1 / 60)
  expect(scale).toBeLessThan(0.85)
  expect(pacer.scale).toBeCloseTo(scale)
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
