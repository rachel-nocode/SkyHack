import { describe, expect, test } from 'vitest'
import type { RaceStats } from '../sim/quick-race'
import { posterName, posterWords, type Run } from './poster'

const stats: RaceStats = {
  score: 41250, rank: 'S', place: 2, knockouts: 5, nearMisses: 9, bestChain: 4, topSpeedMph: 188, seconds: 84.62,
  recording: { seconds: 84.62, along: [], across: [], returns: [] }, ghost: null,
}
const run = (change: Partial<RaceStats> = {}): Run => ({ tag: 'RAY', stats: { ...stats, ...change }, day: new Date(2026, 11, 28, 20, 15) })

describe('the poster', () => {
  test("shows this run's own numbers", () => {
    expect(posterWords(run())).toEqual({
      tag: 'RAY', place: '2', ordinal: 'ND', time: '1:24.6', rank: 'S', facts: ['41,250 points', '5 knockouts', '188 mph'],
      verdict: 'They will remember you.', day: 'Dec 28, 2026',
    })
  })

  test('counts a single knockout as one', () => {
    expect(posterWords(run({ knockouts: 1 })).facts[1]).toBe('1 knockout')
    expect(posterWords(run({ knockouts: 0 })).facts[1]).toBe('0 knockouts')
  })

  test('is saved under a name that says whose it is', () => {
    expect(posterName(run())).toBe('skyline-overdrive-ray-2nd.jpg')
  })
})
