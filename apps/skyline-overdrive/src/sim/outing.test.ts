import { expect, it } from 'vitest'
import { AREAS } from './areas'
import { outingOn } from './outing'
import { Race } from './race'
import { hold } from './test-rides'

it('a ride for the view is slow, empty, and has no end', () => {
  const [{ course }] = AREAS
  const race = new Race(1, outingOn(course, 2000))
  const events = hold(race, {}, 20)
  expect(race.phase).toBe('racing')
  expect(race.rivals).toHaveLength(0)
  expect(race.traffic.vehicles).toHaveLength(0)
  expect(race.player.v).toBeLessThan(32)
  expect(race.player.s).toBeGreaterThan(2400)
  expect(events.filter(({ type }) => type === 'pickup' || type === 'wreck' || type === 'finish')).toEqual([])
})
