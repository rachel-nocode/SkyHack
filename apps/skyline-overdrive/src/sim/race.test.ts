import { describe, expect, it } from 'vitest'
import { Autopilot } from './autopilot'
import { SKYLINE } from './courses'
import type { RaceEvent, RaceEventType } from './events'
import type { QuickRace, RaceStats } from './quick-race'
import { NEUTRAL_INPUT, Race, type RaceInput } from './race'
import { EDGE } from './rider'
import { FIELD_SIZE } from './roster'
import { LANES } from './track'
import { VEHICLE_SHAPES, type Vehicle } from './traffic'

const FRAME = 1 / 60

function run(seed: number, skill: number) {
  const race = new Race(seed)
  const pilot = new Autopilot(skill, seed + 1)
  const events: RaceEvent[] = []
  for (let i = 0; i < 60 * 240 && race.phase !== 'finished'; i += 1) {
    race.step(FRAME, pilot.drive(race, FRAME))
    events.push(...race.drainEvents())
  }
  const { stats } = race.goal as QuickRace
  return { race, stats: stats as RaceStats, events, count: (type: RaceEventType) => events.filter((event) => event.type === type).length }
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

describe('takedowns', () => {
  /** Knocks out the rival beside the player, and stops on the frame it happens. */
  function takeDown(prepare?: (scene: ReturnType<typeof sparring>) => void) {
    const scene = sparring()
    scene.rival.health = 1
    prepare?.(scene)
    scene.race.step(FRAME, { ...NEUTRAL_INPUT, strike: true })
    for (let i = 0; i < 60 && !scene.race.takedown; i += 1) scene.race.step(FRAME, NEUTRAL_INPUT)
    scene.race.drainEvents()
    return scene
  }

  it('start with the knockout, in slow motion, and are over in a moment', () => {
    const { race, rival } = takeDown()
    expect(race.takedown).toMatchObject({ rival, side: 1, overEdge: false })
    hold(race, {}, FRAME)
    expect(race.pace).toBeLessThan(0.3)
    hold(race, {}, 1)
    expect(race.takedown).not.toBeNull()
    hold(race, {}, 1)
    expect(race.takedown).toBeNull()
    expect(race.pace).toBe(1)
  })

  it('last longer for the leader', () => {
    const { race } = takeDown(({ rival }) => { rival.profile = { ...rival.profile, style: 'leader' } })
    hold(race, {}, 2.4)
    expect(race.takedown).not.toBeNull()
    hold(race, {}, 0.6)
    expect(race.takedown).toBeNull()
  })

  it('keep the player safe until the camera is back, and a moment longer', () => {
    const { race } = takeDown()
    const attacker = race.rivals[1]
    let since = 0
    while (since < 0.4) {
      attacker.s = race.player.s
      attacker.x = race.player.x - 1.8
      if (!attacker.attack) race.rivalAttacks(attacker, 'strike')
      race.step(FRAME, NEUTRAL_INPUT)
      expect(race.drainEvents().some((event) => event.type === 'hit' && event.victim === 0)).toBe(false)
      if (!race.takedown) since += FRAME
    }
  })

  it('steer the bike round traffic while nobody is watching the road', () => {
    const { race } = takeDown()
    const { player, traffic } = race
    const { halfLength, halfWidth, height } = VEHICLE_SHAPES.truck
    const truck: Vehicle = { id: 1, kind: 'truck', s: player.s + 30, x: player.x, v: 0, halfLength, halfWidth, height, passed: false, paint: 0 }
    traffic.vehicles.push(truck)
    while (player.s < truck.s + 10) {
      race.step(FRAME, NEUTRAL_INPUT)
      const inside = Math.abs(player.s - truck.s) < halfLength && Math.abs(player.x - truck.x) < halfWidth
      expect(inside).toBe(false)
    }
    expect(player.state).toBe('ride')
    expect(race.nearMisses).toBe(0)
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
    for (const { stats } of Object.values(results).flat()) {
      expect(stats).not.toBeNull()
      expect(stats.seconds).toBeGreaterThan(60)
      expect(stats.seconds).toBeLessThan(125)
      expect(stats.place).toBeGreaterThanOrEqual(1)
      expect(stats.place).toBeLessThanOrEqual(FIELD_SIZE)
    }
  })

  it('reward skill with better places, more knockouts and higher scores', () => {
    const summary = Object.fromEntries(
      Object.entries(results).map(([name, runs]) => {
        const pick = (key: 'place' | 'knockouts' | 'score' | 'seconds' | 'nearMisses') =>
          Math.round(mean(runs.map(({ stats }) => stats[key])) * 10) / 10
        return [name, {
          place: pick('place'), knockouts: pick('knockouts'), score: pick('score'), seconds: pick('seconds'),
          nearMisses: pick('nearMisses'), wrecks: mean(runs.map(({ count }) => count('wreck'))),
          ranks: runs.map(({ stats }) => stats.rank).join(' '),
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
      expect(race.player.s).toBeGreaterThan(SKYLINE.gaps[0].to)
      expect(events.some((event) => event.type === 'leap' || event.type === 'respawn')).toBe(true)
    }
  })

  it('give the same race for the same seed', () => {
    expect(run(42, 0.5).stats).toEqual(run(42, 0.5).stats)
  })
})
