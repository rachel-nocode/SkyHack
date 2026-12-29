import { expect, test } from 'vitest'
import { Attract } from './attract'

test('every clip on the start screen has a live race in it from beginning to end', () => {
  const reel = new Attract()
  for (let clip = 0; clip < 6; clip += 1) {
    const race = reel.next()
    expect(race.phase).toBe('racing')
    const from = race.player.s
    let cuts = 0
    while (!reel.over) {
      if (reel.cue(1 / 60)) cuts += 1
      race.step(1 / 60, reel.drive(1 / 60))
    }
    expect(cuts).toBeGreaterThan(0)
    expect(race.player.s).toBeGreaterThan(from + 200)
  }
})
