import type { GhostRide } from '../sim/ghost'
import type { RaceStats } from '../sim/quick-race'
import type { Rank } from '../sim/score'
import { readRide, writeRide } from './ghost-link'
import { SAMPLE_RIDE } from './sample-ride'
import { recall, remember } from './storage'

/** Today's board for the quick race. */

export interface ScoreEntry {
  id: string
  tag: string
  score: number
  place: number
  knockouts: number
  nearMisses: number
  topSpeedMph: number
  seconds: number
  rank: Rank
  at: number
  /** The whole ride, the way it goes into a link. Only the best of the day keeps theirs, because that is the one to beat. */
  ride?: string
  /** Shipped with the game so the first player has someone to beat. Always labelled. */
  sample?: boolean
}

const SAMPLES: ReadonlyArray<readonly [tag: string, score: number, place: number, knockouts: number, seconds: number, rank: Rank]> = [
  ['ACE', 61492, 1, 6, 75.17, 'S'], ['ZIP', 52700, 2, 5, 78, 'A'], ['REX', 41300, 3, 4, 81, 'A'], ['BEE', 29800, 4, 3, 84, 'B'], ['SKY', 20600, 6, 1, 89, 'B'],
]

export function today(): string {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

function samples(): ScoreEntry[] {
  return SAMPLES.map(([tag, score, place, knockouts, seconds, rank]) => ({
    id: `sample-${tag}`, tag, score, place, knockouts, seconds, rank, nearMisses: 8, topSpeedMph: 188, at: 0, ride: SAMPLE_RIDE, sample: true,
  }))
}

function isEntry(value: unknown): value is ScoreEntry {
  const entry = value as Partial<ScoreEntry> | null
  return typeof entry === 'object' && entry !== null && typeof entry.tag === 'string' && Number.isFinite(entry.score) && Number.isFinite(entry.place)
}

const ranked = (entries: readonly ScoreEntry[]): ScoreEntry[] =>
  [...entries].sort((a, b) => b.score - a.score || a.seconds - b.seconds).map((entry, i) => (i === 0 ? entry : { ...entry, ride: undefined }))

export function loadScores(): ScoreEntry[] {
  const saved = recall<unknown[]>(`scores:${today()}`)
  return ranked(Array.isArray(saved) ? saved.filter(isEntry) : samples())
}

/** The best ride of the day, to race against. */
export function champion(): GhostRide | null {
  return readRide(loadScores()[0]?.ride ?? '') ?? readRide(SAMPLE_RIDE)
}

/** Every ride of the day is kept, so the position is always real and the download is complete. */
export function addScore(tag: string, stats: RaceStats): { entries: ScoreEntry[]; id: string; position: number } {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const { score, rank, place, knockouts, nearMisses, topSpeedMph, seconds } = stats
  const ride = writeRide({ ...stats.recording, tag })
  const entries = ranked([...loadScores(), { id, tag, score, rank, place, knockouts, nearMisses, topSpeedMph, seconds, at: Date.now(), ride }])
  remember(`scores:${today()}`, entries)
  return { entries, id, position: entries.findIndex((entry) => entry.id === id) + 1 }
}

export function resetScores(): ScoreEntry[] {
  remember(`scores:${today()}`, samples())
  return loadScores()
}

export function scoresAsCsv(entries: readonly ScoreEntry[]): string {
  const rows = entries.map((entry, i) => [
    i + 1, entry.tag, entry.score, entry.place, entry.knockouts, entry.nearMisses, entry.topSpeedMph, entry.seconds.toFixed(1), entry.rank,
    entry.sample ? 'yes' : 'no', entry.at ? new Date(entry.at).toISOString() : '',
  ].join(','))
  return ['position,tag,score,place,knockouts,near_misses,top_speed_mph,seconds,rank,sample,time', ...rows].join('\n')
}

export interface Preferences {
  muted: boolean
  /** Last tag typed on this machine. */
  tag: string
  /** Picked for this device after it struggled. Empty means guess. */
  quality?: string
}

export function loadPreferences(): Preferences {
  return { muted: false, tag: '', ...recall<Partial<Preferences>>('preferences') }
}

export function savePreferences(change: Partial<Preferences>): void {
  remember('preferences', { ...loadPreferences(), ...change })
}
