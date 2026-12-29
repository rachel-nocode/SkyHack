import { expect, test } from 'vitest'
import { FramePacer } from './frame-pacer'

function run(pacer: FramePacer, seconds: number, frames: number): number {
  for (let i = 0; i < frames; i += 1) pacer.note(seconds)
  return pacer.scale
}

test('a slow device gets fewer pixels, but never too few', () => {
  const pacer = new FramePacer()
  expect(run(pacer, 1 / 30, 60)).toBeLessThan(1)
  expect(run(pacer, 1 / 15, 2000)).toBe(0.5)
  expect(pacer.struggling).toBe(true)
})

test('a slow start is forgiven', () => {
  const pacer = new FramePacer()
  expect(run(pacer, 1 / 20, 200)).toBe(0.5)
  expect(run(pacer, 1 / 60, 60 * 30)).toBe(1)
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
  expect(run(pacer, 5, 200)).toBe(1)
})
