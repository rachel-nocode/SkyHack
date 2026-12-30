import { expect, test } from 'vitest'
import { clock, duel, gap, ordinal, points } from './format'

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

test('nobody is ever zero seconds ahead of a ghost', () => {
  expect([-1.24, -0.04, 0.04, 0.8].map((lead) => gap(lead, 'ACE')))
    .toEqual(['1.2 s behind ACE', 'Level with ACE', 'Level with ACE', '0.8 s ahead of ACE'])
})

test('the finish says who was faster, however close it was', () => {
  expect([74.2, 75.16, 75.18, 76.47].map((seconds) => duel(seconds, { tag: 'ACE', seconds: 75.17 })))
    .toEqual(['You beat ACE by 1.0 s.', 'You beat ACE by a hair.', 'ACE was a hair faster.', 'ACE was 1.3 s faster.'])
})
