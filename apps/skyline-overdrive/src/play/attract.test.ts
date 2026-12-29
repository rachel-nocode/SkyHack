import { describe, expect, test } from 'vitest'
import { AREAS } from '../sim/areas'
import { Attract } from './attract'

const ROADS = [null, ...AREAS.keys()]

describe('every clip behind the start screen', () => {
  test.each(ROADS)('on road %s has a live ride in it from beginning to end, and somebody goes down', (area) => {
    const reel = new Attract()
    const seeds = new Set<string>()
    // Round once and a bit, so the last clip hands over to the first.
    for (let clip = 0; clip < 7; clip += 1) {
      const race = reel.next(area)
      expect(race.phase).toBe('racing')
      const from = race.player.s
      const before = race.knockouts
      let cuts = 0
      while (!reel.over) {
        if (reel.cue(1 / 60)) cuts += 1
        race.step(1 / 60, reel.drive(1 / 60))
        expect(race.phase).toBe('racing')
      }
      expect(cuts).toBeGreaterThan(0)
      expect(race.player.s).toBeGreaterThan(from + 200)
      expect(race.knockouts).toBeGreaterThan(before)
      expect(race.drainEvents().some(({ type }) => type === 'wreck')).toBe(false)
      seeds.add(`${from}`)
    }
    expect(seeds.size).toBeGreaterThan(2)
  })
})
