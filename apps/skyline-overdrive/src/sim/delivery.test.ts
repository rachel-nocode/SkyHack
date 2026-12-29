import { describe, expect, it } from 'vitest'
import { AREAS, deliveryThrough } from './areas'
import { CHARGE_LOW, throb, type Area, type Delivery } from './delivery'
import type { RaceEvent, RaceEventType } from './events'
import { Race } from './race'
import { emptyRoad, FRAME, hold, rideOut } from './test-rides'

const [GOLDEN] = AREAS
const LAST_STOP = AREAS[AREAS.length - 1]
const deliveryOf = (race: Race) => race.goal as Delivery

/** The first moment in an area, with nobody else on the road but the gang. */
function enter(area: Area = GOLDEN, losses = 0) {
  const race = new Race(7, deliveryThrough(area, losses))
  emptyRoad(race)
  return { race, goal: deliveryOf(race), events: hold(race, {}, FRAME / 2) }
}

/** Everyone on the road goes down at once, and the slow motion is skipped. */
function beatEveryone(race: Race): void {
  for (const rival of race.rivals) race.hurtRival(rival, Infinity, 'strike', 1)
  race.takedown = null
}

const waves = (events: RaceEvent[], type: 'wave' | 'waveCleared' = 'wave') =>
  events.flatMap((event) => (event.type === type ? event.number : []))
const has = (events: RaceEvent[], type: RaceEventType) => events.some((event) => event.type === type)

describe('the way into an area', () => {
  it.each(AREAS)('$name: the bike is moving and the gang is close, from the very first moment', (area) => {
    const { race, events } = enter(area)
    expect(race.phase).toBe('racing')
    expect(race.player.v).toBeGreaterThan(45)
    expect(waves(events)).toEqual([1])
    expect(race.rivals.length).toBeGreaterThan(0)
    for (const { s } of race.rivals) expect(Math.abs(s - race.player.s)).toBeLessThan(60)
  })
})

describe('waves', () => {
  it('come early once the road is clear, but never before their place on the road', () => {
    const { race, goal } = enter()
    const [, second] = GOLDEN.waves
    hold(race, {}, 5)
    expect(goal.left(race)).toHaveLength(GOLDEN.waves[0].foes.length)
    beatEveryone(race)
    race.player.s = second.from - 60
    const before = hold(race, {}, 0.5)
    expect(waves(before, 'waveCleared')).toEqual([1])
    expect(waves(before)).toEqual([])
    expect(waves(hold(race, {}, 2))).toEqual([2])
    expect(race.player.s).toBeLessThan(second.at)
  })

  it('come on time when somebody is still up from the wave before', () => {
    const { race } = enter()
    const [, second] = GOLDEN.waves
    race.player.s = second.at - 80
    expect(waves(hold(race, {}, 0.5))).toEqual([])
    expect(waves(hold(race, {}, 2))).toEqual([2])
  })

  it('are only beaten when the ones who come late are down too', () => {
    const { race, goal } = enter()
    beatEveryone(race)
    expect(waves(hold(race, {}, 0.5), 'waveCleared')).toEqual([])
    expect(goal.left(race).length).toBeGreaterThan(0)
  })
})

describe('the battery', () => {
  it('runs down, and once it is flat the ride is lost and the bike stops where it is', () => {
    const { race, goal } = enter()
    goal.charge = 0.01
    expect(has(hold(race, {}, 2), 'finish')).toBe(true)
    expect(goal).toMatchObject({ won: false, lost: true, charge: 0 })
    expect(goal.stats?.rank).toBe('C')
    hold(race, {}, 8)
    expect(race.player.v).toBeLessThan(1)
  })

  it('waits while the camera watches somebody fall', () => {
    const { race, goal } = enter()
    goal.charge = 0.5
    race.hurtRival(race.rivals[0], Infinity, 'strike', 1)
    const { charge } = goal
    hold(race, {}, 0.5)
    expect(race.takedown).not.toBeNull()
    expect(goal.charge).toBe(charge)
  })

  it('is charged by knockouts and power cells, and a crash costs a part of it', () => {
    const { race, goal } = enter()
    const change = (happens: () => void) => {
      goal.charge = 0.5
      happens()
      return goal.charge - 0.5
    }
    expect(change(() => race.hurtRival(race.rivals[0], Infinity, 'strike', 1))).toBeGreaterThan(0.05)
    expect(change(() => race.emit({ type: 'pickup', kind: 'cell' }))).toBeGreaterThan(0.05)
    expect(change(() => race.emit({ type: 'pickup', kind: 'nitro' }))).toBe(0)
    expect(change(() => race.emit({ type: 'wreck', cause: 'traffic', side: 1 }))).toBeLessThan(-0.1)
    expect(goal.wrecks).toBe(1)
  })

  it('calls for help once when it gets low, and again only after it was charged', () => {
    const { race, goal } = enter()
    const low = () => hold(race, {}, 0.5).filter(({ type }) => type === 'chargeLow').length
    goal.charge = CHARGE_LOW + 0.001
    expect(low()).toBe(1)
    expect(low()).toBe(0)
    goal.charge = CHARGE_LOW + 0.1
    expect(low()).toBe(0)
    goal.charge = CHARGE_LOW + 0.001
    expect(low()).toBe(1)
  })

  it('lasts longer every time the area was lost before', () => {
    const used = [0, 1, 2, 9].map((losses) => {
      const { race, goal } = enter(GOLDEN, losses)
      hold(race, {}, 3)
      return 1 - goal.charge
    })
    expect(used[1]).toBeLessThan(used[0])
    expect(used[2]).toBeLessThan(used[1])
    expect(used[3]).toBeCloseTo(used[2])
  })
})

describe('the heartbeat', () => {
  it('gets faster as the battery runs down', () => {
    const beats = [1, 0.5, 0.1].map((charge) => {
      const { race, goal } = enter()
      let count = 0
      for (let i = 0; i < 20; i += 1) {
        goal.charge = charge
        count += hold(race, {}, 0.5).filter(({ type }) => type === 'beat').length
      }
      return count * 6
    })
    expect(beats[0]).toBeGreaterThan(60)
    expect(beats[1]).toBeGreaterThan(beats[0])
    expect(beats[2]).toBeGreaterThan(beats[1])
    expect(beats[2]).toBeLessThan(160)
  })

  it('squeezes twice in every beat, and rests before the next one', () => {
    expect(throb(0)).toBe(1)
    expect(throb(0.25)).toBeLessThan(0.15)
    expect(throb(0.27)).toBeGreaterThan(0.5)
    expect(throb(0.99)).toBeLessThan(0.01)
  })
})

describe('the gate', () => {
  /** Rides through the gate with one of the gang right behind, and one who is long gone. */
  function getThrough() {
    const { race, goal } = enter()
    hold(race, {}, 5)
    const [follower, runaway] = race.rivals
    const { length } = race.track.course
    race.player.s = length - 1
    follower.s = length - 20
    runaway.s = length + 60
    const { total } = race.score
    return { race, goal, follower, runaway, total, events: hold(race, {}, 2) }
  }

  it('shuts behind the player and stops whoever follows, for no points', () => {
    const { goal, follower, events } = getThrough()
    expect(goal).toMatchObject({ won: true, lost: false, shut: 1 })
    expect(has(events, 'gateShut')).toBe(true)
    expect(events.find(({ type }) => type === 'knockout')).toMatchObject({ rider: follower.id, cause: 'gate', score: 0 })
  })

  it('lets the ones who are far ahead ride on', () => {
    const { runaway } = getThrough()
    expect(runaway.state).toBe('ride')
    expect(runaway.mode).toBe('escape')
  })
})

describe('the hospital', () => {
  it('is where the bike rolls up and stops by itself', () => {
    const { race, goal } = enter(LAST_STOP)
    beatEveryone(race)
    race.player.s = LAST_STOP.course.length - 1
    hold(race, {}, 0.5)
    expect(goal.won).toBe(true)
    let seconds = 0
    while (race.player.v > 0.5 && seconds < 30) {
      hold(race, {}, 1)
      seconds += 1
    }
    const [doors] = LAST_STOP.course.halls
    expect(seconds).toBeLessThan(16)
    expect(race.player.s).toBeGreaterThan(doors.from)
    expect(race.player.s).toBeLessThan(doors.to)
  })
})

describe('whole areas', () => {
  const seeds = Array.from({ length: 8 }, (_, i) => i * 17 + 5)
  const wins = (area: Area, skill: number, losses = 0) =>
    seeds.filter((seed) => deliveryOf(rideOut(seed, skill, deliveryThrough(area, losses)).race).won).length

  it.each(AREAS)('$name can be won by somebody who knows the game', (area) => {
    expect(wins(area, 1)).toBeGreaterThanOrEqual(seeds.length - 1)
  })

  it('the first one lets beginners through, and the last one makes them try again', () => {
    expect(wins(GOLDEN, 0.1)).toBe(seeds.length)
    expect(wins(LAST_STOP, 0.1)).toBeLessThan(seeds.length)
    expect(wins(LAST_STOP, 0.1, 2)).toBeGreaterThan(wins(LAST_STOP, 0.1))
  })

  it('play out the same for the same seed', () => {
    const stats = () => deliveryOf(rideOut(42, 0.5, deliveryThrough(GOLDEN)).race).stats
    expect(stats()).toEqual(stats())
  })
})
