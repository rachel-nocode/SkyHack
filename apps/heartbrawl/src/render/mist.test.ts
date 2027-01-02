import { describe, expect, it } from 'vitest'
import { AREAS, deliveryThrough } from '../sim/areas'
import type { Area } from '../sim/delivery'
import { Race } from '../sim/race'
import { hold } from '../sim/test-rides'
import { CLEAR, mistAround, swallowed } from './mist'

const [GOLDEN, THUNDERHEAD] = AREAS
const LAST_STOP = AREAS[AREAS.length - 1]

/** How the air looks from this many metres behind the end of an area. */
function at(area: Area, past: number, race = new Race(1, deliveryThrough(area))) {
  race.player.s = area.course.length + past
  return mistAround(race)
}

describe('the mist between two areas', () => {
  it('is nowhere to be seen on the road, or in a quick race', () => {
    expect(at(GOLDEN, -400)).toEqual(CLEAR)
    expect(mistAround(new Race(1))).toEqual(CLEAR)
  })

  it('leaves the gate in plain sight, and then closes all at once', () => {
    expect(at(GOLDEN, 0).depth).toBeLessThan(0.25)
    expect(at(GOLDEN, 60).depth).toBeGreaterThan(0.6)
    expect(at(GOLDEN, 85).depth).toBe(1)
  })

  it('takes on the colours of the next road on the way', () => {
    expect(at(GOLDEN, -70).turn).toBeGreaterThan(0.2)
    expect(at(GOLDEN, 30).turn).toBe(1)
  })

  it('opens again for whoever rides out of it, and was never there for anyone who starts on this road', () => {
    const { kit } = new Race(1, deliveryThrough(GOLDEN))
    const arriving = new Race(1, deliveryThrough(THUNDERHEAD, { kit }))
    expect(mistAround(arriving).depth).toBe(1)
    arriving.player.s += 90
    expect(mistAround(arriving).depth).toBe(0)
    expect(mistAround(new Race(1, deliveryThrough(THUNDERHEAD))).depth).toBe(0)
  })

  it('stays away from the hospital', () => {
    expect(at(LAST_STOP, 60)).toEqual(CLEAR)
  })

  it('has swallowed the player a moment after the gate, but only once the area is won', () => {
    const race = new Race(1, deliveryThrough(GOLDEN))
    at(GOLDEN, -1, race)
    hold(race, {}, 0.2)
    expect(race.phase).toBe('finished')
    expect(swallowed(race)).toBe(false)
    at(GOLDEN, 61, race)
    expect(swallowed(race)).toBe(true)
    race.phase = 'racing'
    expect(swallowed(race)).toBe(false)
  })
})
