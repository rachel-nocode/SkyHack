import { expect, test } from 'vitest'
import { clock, ordinal, points } from './format'

test('places read the way people say them', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map((place) => place + ordinal(place)))
    .toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th'])
})

test('the clock never shows sixty seconds', () => {
  expect([0, 9.94, 59.97, 74.04, 600].map(clock)).toEqual(['0:00.0', '0:09.9', '1:00.0', '1:14.0', '10:00.0'])
})

test('scores are whole numbers with commas', () => {
  expect(points(52351.6)).toBe('52,352')
})
