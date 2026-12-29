import type { RaceStats } from '../sim/race'
import type { Rank } from '../sim/score'

/** Today's board. It lives on this machine only, so a booth needs no internet. */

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
  /** Shipped with the game so the first player has someone to beat. Always labelled. */
  sample?: boolean
}

const PREFIX = 'skyline-overdrive-2:'

const SAMPLES: ReadonlyArray<readonly [tag: string, score: number, place: number, knockouts: number, seconds: number, rank: Rank]> = [
  ['ACE', 41200, 1, 6, 78, 'S'], ['ZIP', 34600, 2, 5, 80, 'A'], ['REX', 27300, 3, 4, 83, 'A'], ['BEE', 19800, 4, 3, 86, 'B'], ['SKY', 12400, 6, 1, 91, 'B'],
]

/** Private windows can refuse to save. Then scores last until the page closes. */
const unsaved = new Map<string, string>()

function read<T>(key: string): T | null {
  try {
    const raw = unsaved.get(key) ?? localStorage.getItem(PREFIX + key)
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    // Blocked storage or damaged data: carry on as if nothing was saved.
    return null
  }
}

function write(key: string, value: unknown): void {
  const text = JSON.stringify(value)
  try {
    localStorage.setItem(PREFIX + key, text)
  } catch {
    unsaved.set(key, text)
  }
}

export function today(): string {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

function samples(): ScoreEntry[] {
  return SAMPLES.map(([tag, score, place, knockouts, seconds, rank]) => ({
    id: `sample-${tag}`, tag, score, place, knockouts, seconds, rank, nearMisses: 8, topSpeedMph: 188, at: 0, sample: true,
  }))
}

function isEntry(value: unknown): value is ScoreEntry {
  const entry = value as Partial<ScoreEntry> | null
  return typeof entry === 'object' && entry !== null && typeof entry.tag === 'string' && Number.isFinite(entry.score) && Number.isFinite(entry.place)
}

const ranked = (entries: ScoreEntry[]) => [...entries].sort((a, b) => b.score - a.score || a.seconds - b.seconds)

export function loadScores(): ScoreEntry[] {
  const saved = read<unknown[]>(`scores:${today()}`)
  return ranked(Array.isArray(saved) ? saved.filter(isEntry) : samples())
}

/** Every ride of the day is kept, so the position is always real and the download is complete. */
export function addScore(tag: string, stats: RaceStats): { entries: ScoreEntry[]; id: string; position: number } {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const { score, rank, place, knockouts, nearMisses, topSpeedMph, seconds } = stats
  const entry: ScoreEntry = { id, tag, score, rank, place, knockouts, nearMisses, topSpeedMph, seconds, at: Date.now() }
  const entries = ranked([...loadScores(), entry])
  write(`scores:${today()}`, entries)
  return { entries, id, position: entries.indexOf(entry) + 1 }
}

export function resetScores(): ScoreEntry[] {
  write(`scores:${today()}`, samples())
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
  return { muted: false, tag: '', ...read<Partial<Preferences>>('preferences') }
}

export function savePreferences(change: Partial<Preferences>): void {
  write('preferences', { ...loadPreferences(), ...change })
}
