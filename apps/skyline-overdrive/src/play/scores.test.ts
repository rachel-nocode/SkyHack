import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RaceStats } from '../sim/quick-race'

const ride = (score: number, seconds = 80): RaceStats => ({
  score, seconds, rank: 'A', place: 2, knockouts: 5, nearMisses: 4, bestChain: 6, topSpeedMph: 180,
} as RaceStats)

/** A stand-in for the browser's storage. */
function storage(refuse = false): Storage {
  const kept = new Map<string, string>()
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refuse) throw new Error('Storage is full')
      kept.set(key, value)
    },
  } as unknown as Storage
}

const fresh = () => import('./scores')

beforeEach(() => vi.resetModules())
afterEach(() => vi.unstubAllGlobals())

test('a new day starts with sample scores, and they all say so', async () => {
  vi.stubGlobal('localStorage', storage())
  const { loadScores } = await fresh()
  const board = loadScores()
  expect(board.length).toBeGreaterThan(0)
  expect(board.every((entry) => entry.sample)).toBe(true)
})

test('a score lands in the right place and stays there', async () => {
  vi.stubGlobal('localStorage', storage())
  const { addScore, loadScores } = await fresh()
  const { id } = addScore('RAE', ride(1e6))
  addScore('LOW', ride(1))
  const board = loadScores()
  expect(board[0]).toMatchObject({ id, tag: 'RAE' })
  expect(board.at(-1)?.tag).toBe('LOW')
  expect(board[0].sample).toBeUndefined()
})

test('a busy day keeps every ride, and the last one still learns its real place', async () => {
  vi.stubGlobal('localStorage', storage())
  const { addScore, loadScores } = await fresh()
  const before = loadScores().length
  for (let i = 0; i < 150; i += 1) addScore('TOP', ride(1e6 + i))
  const { position } = addScore('LOW', ride(1))
  expect(position).toBe(before + 151)
  expect(loadScores()).toHaveLength(before + 151)
})

test('the faster ride wins a tie', async () => {
  vi.stubGlobal('localStorage', storage())
  const { addScore, loadScores } = await fresh()
  addScore('SLO', ride(1e6, 90))
  addScore('FAS', ride(1e6, 70))
  expect(loadScores().slice(0, 2).map((entry) => entry.tag)).toEqual(['FAS', 'SLO'])
})

test.each([['refuses to save', () => storage(true)], ['is missing', () => undefined]])('scores still work when storage %s', async (_, make) => {
  vi.stubGlobal('localStorage', make())
  const { addScore, loadScores } = await fresh()
  addScore('RAE', ride(1e6))
  expect(loadScores()[0].tag).toBe('RAE')
})

test('damaged saved scores do not break the board', async () => {
  const damaged = storage()
  vi.stubGlobal('localStorage', damaged)
  const { loadScores, today } = await fresh()
  damaged.setItem(`skyline-overdrive-2:scores:${today()}`, '[{"tag":"OK","score":5,"place":1},{"tag":7},null]')
  expect(loadScores().map((entry) => entry.tag)).toEqual(['OK'])
})

test('the download has one line for every ride', async () => {
  vi.stubGlobal('localStorage', storage())
  const { addScore, scoresAsCsv } = await fresh()
  const { entries } = addScore('RAE', ride(1e6))
  const lines = scoresAsCsv(entries).split('\n')
  expect(lines).toHaveLength(entries.length + 1)
  expect(lines[1]).toMatch(/^1,RAE,1000000,2,5,/)
})
