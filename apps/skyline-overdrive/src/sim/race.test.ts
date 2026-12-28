import { describe, expect, it } from 'vitest'
import { Autopilot } from './autopilot'
import type { RaceEvent, RaceEventType } from './events'
import { NEUTRAL_INPUT, Race, type RaceInput } from './race'
import { EDGE } from './rider'
import { FIELD_SIZE } from './roster'
import { GAP, LANES } from './track'

const FRAME = 1 / 60

function run(seed: number, skill: number) {
  const race = new Race(seed)
  const pilot = new Autopilot(skill, seed + 1)
  const events: RaceEvent[] = []
  for (let i = 0; i < 60 * 240 && race.phase !== 'finished'; i += 1) {
    race.step(FRAME, pilot.drive(race, FRAME))
    events.push(...race.drainEvents())
  }
  return { race, events, count: (type: RaceEventType) => events.filter((event) => event.type === type).length }
}

function start(seed = 1): Race {
  const race = new Race(seed)
  while (race.phase === 'grid') race.step(FRAME, NEUTRAL_INPUT)
  race.drainEvents()
  return race
}

function hold(race: Race, input: Partial<RaceInput>, seconds: number): RaceEvent[] {
  const events: RaceEvent[] = []
  for (let t = 0; t < seconds; t += FRAME) {
    race.step(FRAME, { ...NEUTRAL_INPUT, ...input })
    events.push(...race.drainEvents())
  }
  return events
}

/** Puts one rival beside the player and sends everyone else, and all traffic, far away. */
function sparring(seed = 3) {
  const race = start(seed)
  race.traffic.vehicles.length = 0
  race.traffic.step = () => {}
  race.rivals.forEach((rival, i) => {
    rival.s = i === 0 ? race.player.s : race.player.s + 900 + i * 50
    rival.cooldown = 99
  })
  const [rival] = race.rivals
  rival.mode = 'fight'
  race.player.x = LANES[1]
  rival.x = LANES[1] + 1.8
  return { race, rival }
}

describe('steering', () => {
  it('goes right when you press right, and left when you press left', () => {
    const right = start()
    const left = start()
    const from = right.player.x
    hold(right, { steer: 1 }, 0.4)
    hold(left, { steer: -1 }, 0.4)
    expect(right.player.x).toBeGreaterThan(from + 1)
    expect(left.player.x).toBeLessThan(from - 1)
  })

  it('never leaves the road', () => {
    const race = start()
    hold(race, { steer: 1, nitro: true }, 6)
    expect(Math.abs(race.player.x)).toBeLessThanOrEqual(EDGE + 1e-6)
  })
})

describe('fighting', () => {
  it('a strike hurts the rival beside you and only lands once a swing', () => {
    const { race, rival } = sparring()
    const before = rival.health
    race.step(FRAME, { ...NEUTRAL_INPUT, strike: true })
    const hits = hold(race, {}, 0.35).filter((event) => event.type === 'hit')
    expect(hits).toHaveLength(1)
    expect(rival.health).toBeLessThan(before)
  })

  it('a kick near the edge sends the rival into the barrier', () => {
    const { race, rival } = sparring()
    race.player.x = 4.2
    rival.x = 6
    rival.health = 35
    race.step(FRAME, { ...NEUTRAL_INPUT, kick: true })
    const events = hold(race, {}, 0.9)
    const knockout = events.find((event) => event.type === 'knockout')
    expect(knockout).toMatchObject({ cause: 'barrier', overEdge: true, side: 1 })
  })

  it('hitting a rival during the wind-up counts as a counter', () => {
    const { race, rival } = sparring()
    race.rivalAttacks(rival, 'strike')
    race.step(FRAME, { ...NEUTRAL_INPUT, strike: true })
    const events = hold(race, {}, 0.3)
    expect(events.some((event) => event.type === 'hit' && event.counter)).toBe(true)
    expect(rival.attack).toBeNull()
  })

  it('swerving away dodges a telegraphed swing', () => {
    const { race, rival } = sparring()
    race.rivalAttacks(rival, 'strike')
    const events = hold(race, { steer: -1 }, 1)
    expect(events.some((event) => event.type === 'hit' && event.victim === 0)).toBe(false)
  })

  it('standing still in front of a swing gets you hit', () => {
    const { race, rival } = sparring()
    race.rivalAttacks(rival, 'strike')
    const events = hold(race, {}, 1)
    expect(events.some((event) => event.type === 'hit' && event.victim === 0)).toBe(true)
  })
})

describe('whole races', () => {
  const seeds = Array.from({ length: 30 }, (_, i) => i * 17 + 5)
  const levels = { beginner: 0.1, regular: 0.5, expert: 1 }
  const results = Object.fromEntries(
    Object.entries(levels).map(([name, skill]) => [name, seeds.map((seed) => run(seed, skill))]),
  )
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

  it('always finish, in a time that suits a booth queue', () => {
    for (const { race } of Object.values(results).flat()) {
      expect(race.stats).not.toBeNull()
      expect(race.stats!.seconds).toBeGreaterThan(60)
      expect(race.stats!.seconds).toBeLessThan(125)
      expect(race.stats!.place).toBeGreaterThanOrEqual(1)
      expect(race.stats!.place).toBeLessThanOrEqual(FIELD_SIZE)
    }
  })

  it('reward skill with better places, more knockouts and higher scores', () => {
    const summary = Object.fromEntries(
      Object.entries(results).map(([name, runs]) => {
        const pick = (key: 'place' | 'knockouts' | 'score' | 'seconds' | 'nearMisses') =>
          Math.round(mean(runs.map(({ race }) => race.stats![key])) * 10) / 10
        return [name, {
          place: pick('place'), knockouts: pick('knockouts'), score: pick('score'), seconds: pick('seconds'),
          nearMisses: pick('nearMisses'), wrecks: mean(runs.map(({ count }) => count('wreck'))),
          ranks: runs.map(({ race }) => race.stats!.rank).join(' '),
        }]
      }),
    )
    console.table(summary)
    expect(summary.expert.place).toBeLessThan(summary.beginner.place)
    expect(summary.expert.knockouts).toBeGreaterThan(summary.beginner.knockouts)
    expect(summary.expert.score).toBeGreaterThan(summary.beginner.score * 1.4)
    expect(summary.beginner.knockouts).toBeGreaterThan(1)
  })

  it('always clear the broken bridge', () => {
    for (const { race, events } of Object.values(results).flat()) {
      expect(race.player.s).toBeGreaterThan(GAP.to)
      expect(events.some((event) => event.type === 'leap' || event.type === 'respawn')).toBe(true)
    }
  })

  it('give the same race for the same seed', () => {
    expect(run(42, 0.5).race.stats).toEqual(run(42, 0.5).race.stats)
  })
})
