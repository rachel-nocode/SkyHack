import { expect, test } from 'vitest'
import { QUALITY, sharpness } from './quality'

test('a full HD screen is drawn pixel for pixel', () => {
  expect(sharpness(QUALITY.high, 1920, 1080, 1)).toBe(1)
})

test('a phone stays as sharp as it can afford', () => {
  expect(sharpness(QUALITY.medium, 390, 664, 3)).toBe(QUALITY.medium.pixelRatio)
})

test.each([
  ['a 4K television', 3840, 2160, 1],
  ['a 5K screen', 2560, 1440, 2],
  ['a very wide desk screen', 3200, 1333, 2],
])('%s costs no more than it has to', (_, width, height, screen) => {
  const drawn = width * height * sharpness(QUALITY.high, width, height, screen) ** 2
  expect(drawn).toBeCloseTo(QUALITY.high.pixels, 0)
})
