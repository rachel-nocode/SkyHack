import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AREAS } from '../sim/areas'
import type { DeliveryStats } from '../sim/delivery'
import { afterLoss, afterWin, isLast, lossesIn, newJourney, pointsBefore, powersFor, reached, totalOf } from './journey'

const LAST = AREAS.length - 1
const ride = (score: number, over: Partial<DeliveryStats> = {}) =>
  ({ score, rank: 'A', knockouts: 8, wrecks: 1, seconds: 60, foes: 10, charge: 0.5, ...over }) as DeliveryStats

describe('a journey', () => {
  it('goes on to the next area after a win, and ends at the last one', () => {
    let journey = newJourney()
    for (let area = 0; area <= LAST; area += 1) {
      expect(journey.area).toBe(area)
      expect(reached(journey)).toBe(area)
      expect(isLast(area)).toBe(area === LAST)
      journey = afterWin(journey, area, ride(100))
    }
    expect(journey.area).toBe(0)
    expect(reached(journey)).toBe(LAST)
    expect(totalOf(journey)).toEqual({ score: 100 * AREAS.length, knockouts: 8 * AREAS.length, wrecks: AREAS.length, seconds: 60 * AREAS.length })
  })

  it('stays where it is after a loss, and counts how often that happened in a row', () => {
    let journey = afterWin(newJourney(), 0, ride(100))
    journey = afterLoss(afterLoss(journey, 1), 1)
    expect(journey.area).toBe(1)
    expect(lossesIn(journey, 1)).toBe(2)
    expect(lossesIn(journey, 0)).toBe(0)
    expect(afterWin(journey, 1, ride(100)).losses).toBe(0)
  })

  it('knows how many points came before an area', () => {
    const journey = [100, 20, 3].reduce((way, score, area) => afterWin(way, area, ride(score)), newJourney())
    expect([0, 1, 2, 3].map((area) => pointsBefore(journey, area))).toEqual([0, 100, 120, 123])
  })

  it('keeps the better of two rides through the same area', () => {
    const first = afterWin(newJourney(), 0, ride(500, { rank: 'S' }))
    expect(afterWin(first, 0, ride(200)).cleared[0]).toMatchObject({ score: 500, rank: 'S' })
    expect(afterWin(first, 0, ride(900, { rank: 'S+' })).cleared[0]).toMatchObject({ score: 900, rank: 'S+' })
  })
})

describe('the powers on the way', () => {
  const journey = afterWin(afterWin(afterWin(newJourney(), 0, ride(1), 'arm'), 1, ride(1), 'ram'), 2, ride(1), 'guard')

  it('are one for every gate behind a rider', () => {
    expect([0, 1, 2, 3].map((area) => powersFor(journey, area))).toEqual([[], ['arm'], ['arm', 'ram'], ['arm', 'ram', 'guard']])
  })

  it('stay after a loss, and change for whoever goes back and picks again', () => {
    expect(afterLoss(journey, 3).powers).toEqual(journey.powers)
    expect(afterWin(journey, 1, ride(1), 'magnet').powers).toEqual(['arm', 'magnet', 'guard'])
  })

  it('are never there twice: picking one from further on swaps the two', () => {
    expect(afterWin(journey, 0, ride(1), 'guard').powers).toEqual(['guard', 'ram', 'arm'])
  })
})

describe('a saved journey', () => {
  const KEY = 'skyline-overdrive-2:journey'
  let saved: Map<string, string>

  beforeEach(() => {
    saved = new Map()
    vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) })
    vi.resetModules()
  })
  afterEach(() => vi.unstubAllGlobals())
  const fresh = () => import('./journey')

  it('carries on where it was', async () => {
    const { loadJourney, saveJourney } = await fresh()
    const journey = afterLoss(afterWin(newJourney(), 0, ride(100), 'ram'), 1)
    saveJourney(journey)
    expect(loadJourney()).toEqual(journey)
  })

  it.each([
    ['nothing', undefined],
    ['nonsense', '{{{'],
    ['the wrong kind of thing', '[1, 2, 3]'],
    ['a damaged ride', '{"area":1,"losses":0,"cleared":[{"rank":"A","score":"many"}]}'],
  ])('starts over when there is %s', async (_, text) => {
    if (text !== undefined) saved.set(KEY, text)
    const { loadJourney } = await fresh()
    expect(loadJourney()).toEqual(newJourney())
  })

  it('never opens an area that was not reached', async () => {
    const cleared = [{ rank: 'A', score: 1, knockouts: 1, wrecks: 0, seconds: 60 }]
    saved.set(KEY, JSON.stringify({ area: 4, losses: -3, cleared, powers: ['ram'] }))
    const { loadJourney } = await fresh()
    expect(loadJourney()).toEqual({ area: 0, losses: 0, cleared, powers: ['ram'] })
  })

  it.each([
    ['from before there were powers', undefined],
    ['with powers that nobody knows', ['wings', 7, null]],
  ])('%s gets one for every gate behind it', async (_, powers) => {
    const cleared = [1, 2, 3].map((score) => ({ rank: 'A', score, knockouts: 1, wrecks: 0, seconds: 60 }))
    saved.set(KEY, JSON.stringify({ area: 3, losses: 0, cleared, powers }))
    const { loadJourney } = await fresh()
    const loaded = loadJourney()
    expect(loaded.area).toBe(3)
    expect(new Set(loaded.powers).size).toBe(3)
  })
})
