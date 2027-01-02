import { describe, expect, it } from 'vitest'
import { AREAS, deliveryThrough } from './areas'
import type { Delivery } from './delivery'
import type { RaceEvent } from './events'
import { middleOf, offerFor, POWER_IDS, POWERS, Powers, wayAt, WAYS, type PowerId } from './powers'
import { Race } from './race'
import { Rng } from './rng'
import { emptyRoad, hold, park, tap } from './test-rides'

const [GOLDEN] = AREAS
const deliveryOf = (race: Race) => race.goal as Delivery
const named = (events: RaceEvent[], type: RaceEvent['type']) => events.filter((event) => event.type === type)

/** On an empty road with these powers, and two of the gang too far ahead to matter. */
function ridingWith(...powers: PowerId[]): Race {
  const race = new Race(7, deliveryThrough(GOLDEN, { powers }))
  emptyRoad(race)
  hold(race, {}, 0.1)
  const [{ profile, meeting }] = race.rivals
  race.addRival(profile, meeting)
  race.pickups.length = 0
  race.rivals.forEach((rival, i) => Object.assign(rival, { s: race.player.s + 300 + i * 60 }))
  return race
}

/** Puts one of the gang near the player: this far to the right, and this far ahead. */
function near(race: Race, x: number, ahead = 0, [rival] = race.rivals) {
  const { player } = race
  return Object.assign(rival, { s: player.s + ahead, x: player.x + x, h: 0, airborne: false, v: player.v, cooldown: 9, mode: 'fight' })
}

describe('the ways through a gate', () => {
  it('are thirds of the road, and everyone is always in one of them', () => {
    expect([-9, -7, -3, 0, 3, 7, 9].map(wayAt)).toEqual([0, 0, 0, 1, 2, 2, 2])
    expect(WAYS.map((_, way) => wayAt(middleOf(way)))).toEqual([0, 1, 2])
  })
})

describe('what waits in a gate', () => {
  it('is one power of every kind, and none that the rider already has', () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const offer = offerFor(new Powers(['arm', 'ram', 'fuse']), new Rng(seed))
      expect(offer.map((id) => POWERS[id].way)).toEqual(WAYS)
      expect(offer).not.toContain('arm')
      expect(offer[1]).toBe('spikes')
    }
  })

  it('is something else for whoever has all of a kind, and never the same thing twice', () => {
    const offer = offerFor(new Powers(['ram', 'spikes', 'fuse', 'arm']), new Rng(3))
    expect(new Set(offer).size).toBe(3)
    expect(POWERS[offer[1]].way).not.toBe('bike')
  })

  it.each(AREAS)('$name: is there from the start, unless the road ends at a door', (area) => {
    const offers = [1, 1, 2].map((seed) => deliveryOf(new Race(seed, deliveryThrough(area))).offer)
    expect(offers[0]).toHaveLength(area.arrival ? 0 : 3)
    expect(offers[1]).toEqual(offers[0])
  })

  it('lights up before the gate, once, and only where there is something to pick', () => {
    const lit = (race: Race) => {
      race.player.s = race.track.course.length - 400
      const before = named(hold(race, {}, 0.5), 'offer').length
      return [before, named(hold(race, {}, 4), 'offer').length]
    }
    expect(lit(ridingWith())).toEqual([0, 1])
    const last = new Race(7, deliveryThrough(AREAS[AREAS.length - 1]))
    emptyRoad(last)
    expect(lit(last)).toEqual([0, 0])
  })

  it.each(WAYS.map((way, i) => [way, i] as const))('goes to whoever takes the way of the %s', (_, way) => {
    const race = ridingWith()
    Object.assign(race.player, { s: race.track.course.length - 1, x: middleOf(way) })
    const events = hold(race, {}, 0.3)
    const { offer, picked } = deliveryOf(race)
    expect(picked).toBe(offer[way])
    expect(named(events, 'power')).toEqual([{ type: 'power', id: picked }])
  })
})

describe('the gang', () => {
  it('answers every power: it gets tougher, and the battery runs down faster', () => {
    const [none, one, four] = [[], ['arm'], ['arm', 'wire', 'guard', 'magnet']].map((powers) => {
      const race = ridingWith(...(powers as PowerId[]))
      deliveryOf(race).charge = 1
      hold(race, {}, 3)
      return { health: race.rivals[0].maxHealth, used: 1 - deliveryOf(race).charge }
    })
    expect(one.health).toBeGreaterThan(none.health)
    expect(four.health).toBeGreaterThan(one.health)
    expect(one.used).toBeGreaterThan(none.used)
    expect(four.used).toBeGreaterThan(one.used)
  })
})

describe('a power', () => {
  /** What the same thing does without the power, and with it. */
  const compare = <T>(power: PowerId, happens: (race: Race) => T): [without: T, having: T] => [happens(ridingWith()), happens(ridingWith(power))]

  it('is known by everyone who rides with it, and there are nine', () => {
    expect(POWER_IDS).toHaveLength(9)
    for (const way of WAYS) expect(POWER_IDS.filter((id) => POWERS[id].way === way)).toHaveLength(3)
    for (const id of POWER_IDS) expect(ridingWith(id).powers.has(id)).toBe(true)
  })

  it('long arm: reaches somebody who is too far away for anybody else', () => {
    const hits = (race: Race) => {
      near(race, 5.1)
      return named(tap(race, 'strike', 0.4), 'hit').length
    }
    expect(compare('arm', hits)).toEqual([0, 1])
  })

  it('live wire: a hit jumps to the next one, and to nobody when there is no one else', () => {
    const shocked = (race: Race) => {
      const [first, second] = race.rivals
      near(race, 1.8, 0, [first])
      near(race, 0, 12, [second])
      const { health } = second
      const events = tap(race, 'strike', 0.4)
      return [named(events, 'arc').length, second.health < health]
    }
    expect(compare('wire', shocked)).toEqual([[0, false], [1, true]])
    const alone = ridingWith('wire')
    near(alone, 1.8)
    expect(named(tap(alone, 'strike', 0.4), 'arc')).toHaveLength(0)
  })

  it('steel boots: one kick hurts three times as much, and pushes harder', () => {
    const [usual, steel] = compare('boots', (race) => {
      const rival = near(race, 1.8)
      const [hit] = named(tap(race, 'kick', 0.13), 'hit')
      return { damage: hit.type === 'hit' ? hit.damage : 0, push: rival.vx }
    })
    expect(steel.damage).toBeGreaterThanOrEqual(usual.damage * 3)
    expect(steel.push).toBeGreaterThan(usual.push)
  })

  it('battering ram: nitro hurts whoever is ahead, and sends cars flying for a price', () => {
    const rammed = (race: Race) => {
      const rival = near(race, 0, 5)
      race.nitro = 1
      return [named(hold(race, { nitro: true }, 0.8), 'rammed').length > 0, rival.health < rival.maxHealth]
    }
    expect(compare('ram', rammed)).toEqual([[false, false], [true, true]])
    const [usual, flying] = compare('ram', (race) => {
      park(race, 30)
      race.nitro = 1
      const events = hold(race, { nitro: true }, 1.2)
      return { crashed: named(events, 'wreck').length, smashed: named(events, 'smashed').length, nitro: race.nitro }
    })
    expect(usual).toMatchObject({ crashed: 1, smashed: 0 })
    expect(flying).toMatchObject({ crashed: 0, smashed: 1 })
    const clear = ridingWith('ram')
    clear.nitro = 1
    hold(clear, { nitro: true }, 1.2)
    expect(flying.nitro).toBeLessThan(clear.nitro - 0.05)
  })

  it('wheel spikes: bumping into somebody hurts them, but not with every frame', () => {
    const bumped = (race: Race) => {
      const rival = near(race, 1)
      const times = named(hold(race, { steer: 1 }, 0.5), 'rammed').length
      return [times, rival.health < rival.maxHealth]
    }
    expect(compare('spikes', bumped)).toEqual([[0, false], [1, true]])
  })

  it('quick fuse: the same hit fills the flame twice as far', () => {
    const [usual, quick] = compare('fuse', (race) => {
      near(race, 1.8)
      tap(race, 'strike', 0.4)
      return race.overdrive.meter
    })
    expect(usual).toBeGreaterThan(0)
    expect(quick).toBeCloseTo(usual * 2)
  })

  it('second chance: the first crash does not count, and the next one does', () => {
    const crash = (race: Race) => {
      race.player.safe = 0
      park(race, 20)
      const events = hold(race, {}, 1.2)
      return [named(events, 'spared').length, named(events, 'wreck').length]
    }
    const race = ridingWith('guard')
    race.player.health = 10
    expect(race.powers.guarded).toBe(true)
    expect(crash(race)).toEqual([1, 0])
    expect(race.player.health).toBeGreaterThanOrEqual(50)
    expect(race.powers.guarded).toBe(false)
    hold(race, {}, 2)
    expect(crash(race)).toEqual([0, 1])
    expect(crash(ridingWith())).toEqual([0, 1])
  })

  it('dynamo: every hit charges the heart', () => {
    const charged = (race: Race) => {
      near(race, 1.8)
      return named(tap(race, 'strike', 0.4), 'charge').length
    }
    expect(compare('dynamo', charged)).toEqual([0, 1])
  })

  it('magnet: things fly to the player from the next lane', () => {
    const taken = (race: Race) => {
      const { player } = race
      race.pickups.push({ id: 0, kind: 'cell', s: player.s + 50, x: player.x + 3.6, h: 0, taken: false })
      return named(hold(race, {}, 1.4), 'pickup').length
    }
    expect(compare('magnet', taken)).toEqual([0, 1])
  })
})
