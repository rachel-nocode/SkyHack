import { describe, expect, it } from 'vitest'
import type { RaceEvent } from './events'
import { OVERDRIVE_SECONDS } from './overdrive'
import { NEUTRAL_INPUT, Race } from './race'
import { emptyRoad, FRAME, hold, tap } from './test-rides'
import { VEHICLE_SHAPES, type Vehicle } from './traffic'

/** On the road, with the meter full and nobody else in sight. */
function ready(): Race {
  const race = new Race(1)
  while (race.phase === 'grid') race.step(FRAME, NEUTRAL_INPUT)
  emptyRoad(race)
  race.rivals.forEach((rival, i) => Object.assign(rival, { s: 900 + i * 20 }))
  race.overdrive.meter = 1
  race.drainEvents()
  return race
}

/** Puts one rival right beside the player. */
function alongside(race: Race) {
  const [rival] = race.rivals
  Object.assign(rival, { s: race.player.s, x: race.player.x + 1.8, v: race.player.v, mode: 'fight' })
  return rival
}

function parked(race: Race, ahead: number): Vehicle {
  const { halfLength, halfWidth, height } = VEHICLE_SHAPES.van
  const vehicle: Vehicle = { id: 99, kind: 'van', s: race.player.s + ahead, x: race.player.x, v: 20, halfLength, halfWidth, height, passed: false, paint: 0 }
  race.traffic.vehicles.push(vehicle)
  return vehicle
}

const start = (race: Race): RaceEvent[] => hold(race, { overdrive: true }, FRAME / 2)
const named = (events: RaceEvent[], type: RaceEvent['type']) => events.filter((event) => event.type === type)

describe('the meter', () => {
  it('fills with every stylish thing, and says so once', () => {
    const race = ready()
    race.overdrive.meter = 0.9
    alongside(race)
    const events = [...tap(race, 'strike', 0.4), ...tap(race, 'strike', 0.4), ...tap(race, 'strike', 0.6)]
    expect(race.overdrive.ready).toBe(true)
    expect(named(events, 'overdriveReady')).toHaveLength(1)
  })

  it('does nothing until it is full', () => {
    const race = ready()
    race.overdrive.meter = 0.98
    expect(named(start(race), 'overdrive')).toHaveLength(0)
    expect(race.overdrive.on).toBe(false)
  })

  it('fills faster in a long chain, where everything is worth more', () => {
    const filled = (chain: number) => {
      const race = ready()
      race.overdrive.meter = 0
      Object.assign(race.score, { chain, timer: 9 })
      alongside(race)
      tap(race, 'strike', 0.6)
      return race.overdrive.meter
    }
    expect(filled(0)).toBeGreaterThan(0)
    expect(filled(8)).toBeGreaterThan(filled(0))
  })

  it('fills faster the louder the crowd is, and not at all in silence', () => {
    const filled = (cheer: number) => {
      const race = ready()
      race.overdrive.meter = 0
      hold(race, { cheer }, 4)
      return race.overdrive.meter
    }
    expect(filled(0)).toBe(0)
    expect(filled(1)).toBeGreaterThan(filled(0.4))
    expect(filled(1)).toBeLessThan(0.4)
  })
})

describe('while it is on', () => {
  it('slows the world down, and lasts as long as its music whatever gets hit', () => {
    const race = ready()
    start(race)
    hold(race, {}, 1.5)
    expect(race.pace).toBeLessThan(0.5)
    alongside(race)
    tap(race, 'strike', OVERDRIVE_SECONDS - 2.2)
    expect(race.overdrive.on).toBe(true)
    const events = hold(race, {}, 1)
    expect(named(events, 'overdrive')).toEqual([{ type: 'overdrive', on: false }])
    hold(race, {}, 1)
    expect(race.pace).toBe(1)
    expect(race.overdrive.meter).toBeLessThan(0.1)
  })

  it('leaves the player as quick as ever', () => {
    const steered = (overdrive: boolean) => {
      const race = ready()
      if (overdrive) {
        start(race)
        hold(race, {}, 1)
      }
      const { x } = race.player
      hold(race, { steer: 1 }, 0.4)
      return race.player.x - x
    }
    expect(steered(true)).toBeGreaterThan(steered(false) * 0.85)
  })

  it('knocks whoever is near off balance the moment it starts', () => {
    const race = ready()
    const rival = alongside(race)
    start(race)
    expect(rival.state).toBe('stagger')
    expect(rival.attack).toBeNull()
  })

  it('makes one blow do the work of several, without stopping to look', () => {
    const race = ready()
    const rival = alongside(race)
    start(race)
    const events = [...tap(race, 'strike', 0.5), ...tap(race, 'strike', 0.5), ...tap(race, 'strike', 0.5)]
    expect(named(events, 'knockout').length).toBeGreaterThan(0)
    expect(rival.state).toBe('down')
    expect(race.takedown).toBeNull()
  })

  it('counts everything stylish twice, and only while it lasts', () => {
    const race = ready()
    expect(race.score.multiplier).toBe(1)
    start(race)
    expect(race.score.multiplier).toBe(2)
    hold(race, {}, OVERDRIVE_SECONDS + 0.1)
    expect(race.score.multiplier).toBe(1)
  })

  it('sends traffic flying instead of ending the ride', () => {
    const race = ready()
    parked(race, 60)
    start(race)
    const events = hold(race, {}, 3)
    expect(named(events, 'smashed')).toHaveLength(1)
    expect(named(events, 'wreck')).toHaveLength(0)
    expect(race.traffic.vehicles).toHaveLength(0)
    expect(race.traffic.flung).toHaveLength(1)
  })

  it('keeps the player safe, and for a moment after', () => {
    const race = ready()
    start(race)
    hold(race, {}, OVERDRIVE_SECONDS + 0.05)
    expect(race.overdrive.on).toBe(false)
    expect(race.player.safe).toBeGreaterThan(0.3)
  })

  it('warns the player in the last of its four bars', () => {
    const race = ready()
    expect(race.overdrive.state).toBe('ready')
    start(race)
    hold(race, {}, OVERDRIVE_SECONDS * 0.7)
    expect(race.overdrive.state).toBe('on')
    hold(race, {}, OVERDRIVE_SECONDS * 0.1)
    expect(race.overdrive.state).toBe('ending')
    hold(race, {}, OVERDRIVE_SECONDS * 0.25)
    expect(race.overdrive.state).toBe('filling')
  })

  it('stops when the ride does', () => {
    const race = ready()
    start(race)
    race.drainEvents()
    race.finish()
    expect(race.overdrive.on).toBe(false)
    expect(race.drainEvents().map(({ type }) => type)).toEqual(['overdrive', 'finish'])
  })
})
