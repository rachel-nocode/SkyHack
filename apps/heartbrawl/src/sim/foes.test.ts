import { describe, expect, it } from 'vitest'
import { AREAS, deliveryThrough } from './areas'
import type { RaceEvent, RaceEventType } from './events'
import { BRUISER, CRUSHER, HAULER, RUNNER, TOLLKEEPER } from './foes'
import { Race } from './race'
import { extraLength, extraWidth } from './rider'
import { setMode, type Rival } from './rival'
import type { Fighter } from './roster'
import { emptyRoad, FRAME, hold, tap } from './test-rides'

const THUNDERHEAD = AREAS[1]
const CLEAR = 1400

/** A quiet, straight enough piece of road, with only these on it, all of them beside the player. */
function meet(...foes: Fighter[]): { race: Race; rivals: Rival[] } {
  const race = new Race(3, deliveryThrough(THUNDERHEAD))
  emptyRoad(race)
  hold(race, {}, FRAME / 2)
  // Everyone who belongs here leaves, and nobody else turns up.
  race.goal.step = () => {}
  race.rivals.forEach((rival) => Object.assign(rival, { state: 'down', s: -900 }))
  race.pickups.forEach((pickup) => { pickup.taken = true })
  Object.assign(race.player, { s: CLEAR, x: 0, safe: 0 })
  const rivals = foes.map((foe) => {
    const rival = race.addRival(foe, { meetAt: 0, leaveAt: Infinity, spacing: 0, hunts: true })
    setMode(rival, 'fight')
    Object.assign(rival, { s: CLEAR, x: extraWidth(rival, race.player) + 1.9, v: race.player.v, cooldown: 99, mineTimer: 99 })
    return rival
  })
  race.drainEvents()
  return { race, rivals }
}

const find = <T extends RaceEventType>(events: RaceEvent[], type: T) =>
  events.find((event): event is Extract<RaceEvent, { type: T }> => event.type === type)

describe('a gang car', () => {
  it('takes many swings, and is too heavy to be knocked off its line', () => {
    const knockedBy = (foe: Fighter) => {
      const { race, rivals: [rival] } = meet(foe)
      const events = tap(race, 'strike', 0.2)
      expect(find(events, 'hit')).toMatchObject({ victim: rival.id })
      return rival
    }
    const car = knockedBy(CRUSHER)
    expect(knockedBy(BRUISER).state).toBe('stagger')
    expect(car.state).toBe('ride')
    expect(car.health).toBeLessThan(car.maxHealth)
    expect(car.health).toBeGreaterThan(car.maxHealth * 0.8)
  })

  it('pushes the player away when they kick it', () => {
    const { race } = meet(CRUSHER)
    tap(race, 'kick', 0.12)
    expect(race.player.vx).toBeLessThan(-4)
  })

  it('hits the barrier and hurts itself when the player brakes out of its way', () => {
    const { race, rivals: [car] } = meet(CRUSHER)
    race.rivalAttacks(car, 'ram')
    const events = hold(race, { brake: true }, 2.4)
    expect(find(events, 'ramMissed')).toMatchObject({ rider: car.id })
    expect(car.health).toBeLessThan(car.maxHealth)
    expect(race.player.health).toBe(race.player.maxHealth)
  })

  it('takes its own side with it when they are in the way', () => {
    const { race, rivals: [car, biker] } = meet(CRUSHER, RUNNER)
    race.rivalAttacks(car, 'ram')
    // The player brakes, and just as the car swings there is a biker in between.
    hold(race, { brake: true }, CRUSHER.tell)
    Object.assign(biker, { s: car.s, x: car.x - 1.8, v: car.v })
    const events = hold(race, { brake: true }, 0.8)
    expect(find(events, 'crunch')).toMatchObject({ rider: car.id, other: biker.id })
    expect(find(events, 'knockout')).toMatchObject({ rider: biker.id, cause: 'crash' })
  })
})

describe('the barrel truck', () => {
  const ahead = (metres: number) => {
    const scene = meet(HAULER)
    const { race, rivals: [truck] } = scene
    Object.assign(truck, { s: race.player.s + metres, x: 0 })
    race.rollBarrels(truck, 1)
    return { ...scene, truck, barrel: race.hazards.barrels[0] }
  }

  it('rolls barrels that blow up when they reach the player', () => {
    const { race } = ahead(24)
    const events = hold(race, {}, 2)
    expect(find(events, 'blast')).toMatchObject({ hitPlayer: true })
    expect(race.player.health).toBeLessThan(race.player.maxHealth)
    expect(race.hazards.barrels).toHaveLength(0)
  })

  it('gets its own barrel back when the player swings at it in time', () => {
    const { race, truck, barrel } = ahead(24)
    while (barrel.s - race.player.s > 5) hold(race, {}, FRAME / 2)
    const events = tap(race, 'strike', 1.5)
    expect(find(events, 'batted')).toBeDefined()
    expect(find(events, 'blast')).toMatchObject({ hitPlayer: false })
    expect(truck.health).toBeLessThan(truck.maxHealth * 0.75)
    expect(race.player.health).toBe(race.player.maxHealth)
  })
})

describe('the boss’s truck', () => {
  /** Rides along the truck until level with one of its tanks. */
  function alongside() {
    const { race, rivals: [rig] } = meet(TOLLKEEPER)
    race.player.x = -2.6
    const levelWith = (metres: number) => Object.assign(rig, { s: race.player.s - metres, x: race.player.x + extraWidth(rig, race.player) + 1.9, v: race.player.v })
    return { race, rig, levelWith }
  }

  it('can only be hurt at its tanks', () => {
    const { race, rig, levelWith } = alongside()
    levelWith(6.4)
    expect(find(tap(race, 'strike', 0.3), 'blocked')).toMatchObject({ rider: rig.id })
    expect(rig.health).toBe(rig.maxHealth)
    levelWith(rig.tanks[0].s)
    race.player.attack = null
    expect(find(tap(race, 'strike', 0.3), 'hit')).toMatchObject({ victim: rig.id })
    expect(rig.health).toBeLessThan(rig.maxHealth)
  })

  it('gets angry at half its tanks, and is out when the last one bursts', () => {
    const { race, rig } = alongside()
    const burst = () => {
      race.hurtRival(rig, Infinity, 'strike', 1)
      return race.drainEvents()
    }
    expect(find(burst(), 'tankBurst')).toMatchObject({ left: 3 })
    expect(rig.enraged).toBe(false)
    expect(find(burst(), 'tankBurst')).toMatchObject({ left: 2 })
    expect(rig.enraged).toBe(true)
    burst()
    expect(rig.state).not.toBe('down')
    const last = burst()
    expect(find(last, 'tankBurst')).toMatchObject({ left: 0 })
    expect(find(last, 'knockout')).toMatchObject({ rider: rig.id })
  })

  it('rolls two barrels side by side once it is angry, and one swing sends both of them back', () => {
    const { race, rivals: [rig] } = meet(TOLLKEEPER)
    const { barrels } = race.hazards
    /** Rolls the next lot, from just far enough ahead. */
    const roll = () => {
      barrels.length = 0
      Object.assign(rig, { s: race.player.s + 24, x: 0, v: race.player.v, mineTimer: 0, state: 'ride' })
      hold(race, {}, FRAME / 2)
      return barrels.length
    }
    expect(roll()).toBe(1)
    race.hurtRival(rig, Infinity, 'strike', 1)
    race.hurtRival(rig, Infinity, 'strike', 1)
    expect(roll()).toBe(2)
    while (barrels[0].s - race.player.s > 5) hold(race, {}, FRAME / 2)
    expect(tap(race, 'strike', 0.4).filter(({ type }) => type === 'batted')).toHaveLength(2)
  })

  it('calls for backup once, when two tanks are left', () => {
    const last = AREAS[AREAS.length - 1]
    const race = new Race(3, deliveryThrough(last))
    emptyRoad(race)
    hold(race, {}, FRAME / 2)
    race.player.s = last.waves[1].at
    // Everyone from the wave before is on the road by now, and so is the boss.
    hold(race, {}, 6)
    const rig = race.rivals.find(({ profile }) => profile.name === TOLLKEEPER.name)
    if (!rig) throw new Error('The boss did not turn up')
    for (const left of [3, 2, 1]) {
      race.hurtRival(rig, Infinity, 'strike', 1)
      expect(rig.tanks.filter(({ health }) => health > 0)).toHaveLength(left)
    }
    // Real time runs slowly after a tank bursts, so this is longer than the wait.
    const events = hold(race, {}, 12)
    expect(events.filter(({ type }) => type === 'joined')).toHaveLength(last.waves[1].backup?.length ?? 0)
  })
})

describe('a truck that has to get by', () => {
  /** How far its nose is behind the back wheel. Below zero they are side by side. */
  const room = ({ player }: Race, truck: Rival) => player.s - truck.s - extraLength(truck, player)
  const inTheWay = ({ player }: Race, truck: Rival) => Math.abs(truck.x - player.x) < extraWidth(truck, player) + 0.9

  it.each([-7, -3, 0, 5, 7.8])('goes round the player instead of pushing them along, %d metres off the middle of the road', (x) => {
    for (const foe of [HAULER, TOLLKEEPER]) {
      for (const side of [-1, 1] as const) {
        const { race, rivals: [truck] } = meet(foe)
        race.player.x = x
        setMode(truck, 'chase')
        Object.assign(truck, { side, x, s: race.player.s - extraLength(truck, race.player) - 12 })
        let seconds = 0
        for (; room(race, truck) > 0 && seconds < 20; seconds += FRAME) {
          hold(race, {}, FRAME / 2)
          if (inTheWay(race, truck)) expect(room(race, truck)).toBeGreaterThan(1)
        }
        expect(seconds).toBeLessThan(5)
      }
    }
  })

  it('makes room for a player who is squeezed against the barrier', () => {
    for (const side of [-1, 1]) {
      const { race, rivals: [truck] } = meet(TOLLKEEPER)
      const { player } = race
      player.x = side * player.body.edge
      Object.assign(truck, { s: player.s, x: side * (player.body.edge - 1), v: player.v })
      hold(race, {}, FRAME / 2)
      expect(Math.abs(player.x - truck.x)).toBeGreaterThan(player.body.halfWidth + truck.body.halfWidth - 0.01)
      expect(Math.abs(player.x)).toBeLessThanOrEqual(player.body.edge)
    }
  })
})

describe('the broken bridge', () => {
  it('carries a biker across, but a car falls through', () => {
    const [{ from, to }] = THUNDERHEAD.course.gaps
    const { race, rivals: [car, biker] } = meet(CRUSHER, BRUISER)
    race.player.s = from - 100
    Object.assign(car, { s: from - 60, x: 4, v: 60 })
    Object.assign(biker, { s: from - 130, x: -4, v: 60 })
    const events = hold(race, {}, 5)
    expect(find(events, 'knockout')).toMatchObject({ rider: car.id, cause: 'fall', overEdge: true })
    expect(biker.state).not.toBe('down')
    expect(biker.s).toBeGreaterThan(to)
    expect(race.player.s).toBeGreaterThan(to)
  })
})
