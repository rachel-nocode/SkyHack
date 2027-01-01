import { describe, expect, it } from 'vitest'
import { ARRIVED } from '../../play/story'
import { AREAS, deliveryThrough } from '../../sim/areas'
import type { RaceEvent } from '../../sim/events'
import { quickRace } from '../../sim/quick-race'
import { Race } from '../../sim/race'
import { POINTS } from '../../sim/score'
import { hold, madeUp } from '../../sim/test-rides'
import { headline, reward } from './messages'

const [GOLDEN, THUNDERHEAD] = AREAS
const LAST_STOP = AREAS[AREAS.length - 1]

function inArea(area = GOLDEN) {
  const race = new Race(5, deliveryThrough(area))
  hold(race, {}, 1.2)
  return race
}

const knockout = (over: Partial<Extract<RaceEvent, { type: 'knockout' }>> = {}): RaceEvent =>
  ({ type: 'knockout', rider: 1, cause: 'strike', side: 1, overEdge: false, score: 800, ...over })

describe('the words across the screen', () => {
  it('name whoever goes down, how, and what it was worth', () => {
    const race = inArea()
    expect(headline(knockout(), race)).toMatchObject({ title: 'Runner is out', detail: 'Clean hit  +800', tone: 'hot' })
    expect(headline(knockout({ overEdge: true }), race)?.detail).toContain('Over the edge')
    expect(headline(knockout({ cause: 'gate', score: 0 }), race)?.detail).toBe('Under the gate')
  })

  it('call the first wave by the name of the area, and later ones by their own', () => {
    const race = inArea(THUNDERHEAD)
    expect(headline({ type: 'wave', number: 1 }, race)?.title).toBe('Thunderhead')
    race.player.s = THUNDERHEAD.waves[1].at
    hold(race, {}, 0.2)
    expect(headline({ type: 'wave', number: 2 }, race)).toMatchObject({ title: 'Crusher', tone: 'calm' })
  })

  it('make more of the boss', () => {
    const race = inArea(LAST_STOP)
    race.player.s = LAST_STOP.waves[1].at
    hold(race, {}, 0.2)
    expect(headline({ type: 'wave', number: 2 }, race)?.tone).toBe('boss')
  })

  it('say the road is clear only after the last wave', () => {
    const race = inArea()
    expect(headline({ type: 'waveCleared', number: 1 }, race)).toBeNull()
    expect(headline({ type: 'waveCleared', number: GOLDEN.waves.length }, race)?.title).toBe('Road clear')
  })

  it('leave the middle of the screen alone once the signs of a gate are lit', () => {
    const race = inArea()
    if (race.goal.kind === 'delivery') race.goal.offering = true
    expect(headline({ type: 'waveCleared', number: GOLDEN.waves.length }, race)).toBeNull()
  })

  it('say when a crash was forgiven', () => {
    expect(headline({ type: 'spared', side: 1 }, inArea())).toEqual({ title: 'Second chance', detail: 'That one did not count', tone: 'cool' })
  })

  const wonIn = (area = GOLDEN) => {
    const race = inArea(area)
    race.player.s = area.course.length
    hold(race, {}, 0.2)
    return race
  }

  it('end a lost ride with what went wrong', () => {
    const lost = inArea()
    hold(lost, {}, 90)
    expect(headline({ type: 'finish' }, lost)?.title).toBe('The battery is flat')
  })

  it('stamp a won one when the gate comes down, and at the last stop say where you are', () => {
    const won = wonIn()
    expect(headline({ type: 'finish' }, won)).toBeNull()
    expect(headline({ type: 'gateShut' }, won)).toMatchObject({ title: 'You made it', rank: won.goal.kind === 'delivery' && won.goal.stats?.rank })
    const there = wonIn(LAST_STOP)
    expect(headline({ type: 'finish' }, there)).toMatchObject({ title: 'You made it', detail: ARRIVED })
    expect(headline({ type: 'gateShut' }, there)).toBeNull()
  })
})

describe('the small rewards', () => {
  it('praise the player, never the gang', () => {
    const race = inArea()
    const hit = { type: 'hit', attacker: 0, victim: 1, kind: 'strike', side: 1, damage: 20, heavy: true, counter: false } as const
    expect(reward(hit, race)?.title).toBe('Heavy hit')
    expect(reward({ ...hit, counter: true }, race)?.title).toBe('Counter')
    expect(reward({ ...hit, attacker: 1, victim: 0 }, race)).toBeNull()
  })

  it('tell the player how to get past a block, and where the boss’s truck is weak', () => {
    const race = inArea(LAST_STOP)
    race.player.s = LAST_STOP.waves[1].at
    hold(race, {}, 1)
    const rig = race.rivals.find(({ tanks }) => tanks.length > 0)
    expect(reward({ type: 'blocked', rider: 1, side: 1 }, race)?.title).toBe('Blocked. Kick to break it')
    expect(reward({ type: 'blocked', rider: rig?.id ?? 0, side: 1 }, race)?.title).toBe('Only the tanks break')
  })

  it('say what the bike itself did to somebody', () => {
    const rammed = { type: 'rammed', rider: 1, side: 1 } as const
    expect(reward({ ...rammed, hard: true }, inArea())).toEqual({ title: 'Rammed', detail: `+${POINTS.heavy}` })
    expect(reward({ ...rammed, hard: false }, inArea())?.title).toBe('Spiked')
  })

  it('count up what there is at a gate', () => {
    expect(reward({ type: 'gateBonus', bonus: 'charge', score: 2209 }, inArea())).toEqual({ title: 'Battery left', detail: '+2,209' })
  })

  it('call the ghost by its three letters', () => {
    const race = new Race(5, quickRace(madeUp([80, 50])))
    expect(reward({ type: 'ghost', ahead: true }, race)?.title).toBe('You passed BOB')
    expect(reward({ type: 'ghost', ahead: false }, race)?.title).toBe('BOB passed you')
  })
})

describe('overdrive', () => {
  it('is named when a new one starts, and ends without a word', () => {
    const race = inArea()
    expect(headline({ type: 'overdrive', on: true, blast: true }, race)?.title).toBe('Overdrive')
    expect(headline({ type: 'overdrive', on: true, blast: false }, race)).toBeNull()
    for (const say of [headline, reward]) expect(say({ type: 'overdrive', on: false, left: 0 }, race)).toBeNull()
  })

  it('says when a part of it was saved, but not over what a gate has to say', () => {
    const race = inArea()
    const saved = { type: 'overdrive', on: false, left: 0.4 } as const
    expect(reward(saved, race)?.title).toBe('Fire saved')
    race.phase = 'finished'
    expect(reward(saved, race)).toBeNull()
  })

  it('says what a car was worth', () => {
    expect(reward({ type: 'smashed', s: 900, x: 0, side: 1 }, inArea())).toEqual({ title: 'Smashed', detail: '+200' })
  })
})
