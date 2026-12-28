import {
  SAMPLE_SCORES,
  STORAGE_SCORES_PREFIX,
  STORAGE_SEEDED_PREFIX,
  STORAGE_SOUND,
} from './constants'
import { todayKey } from './ranks'
import type { Rank, ScoreEntry } from './types'

function scoresKey(day = todayKey()): string {
  return `${STORAGE_SCORES_PREFIX}${day}`
}

function seededKey(day = todayKey()): string {
  return `${STORAGE_SEEDED_PREFIX}${day}`
}

function isScoreEntry(value: unknown): value is ScoreEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as ScoreEntry
  return (
    typeof entry.id === 'string' &&
    typeof entry.tag === 'string' &&
    typeof entry.score === 'number' &&
    typeof entry.position === 'number' &&
    typeof entry.kos === 'number'
  )
}

function safeParse(raw: string | null): ScoreEntry[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isScoreEntry)
  } catch {
    return []
  }
}

function sortScores(entries: ScoreEntry[]): ScoreEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.position - b.position
  })
}

export function loadSoundEnabled(): boolean {
  const raw = localStorage.getItem(STORAGE_SOUND)
  if (raw === null) return true
  return raw !== '0'
}

export function saveSoundEnabled(enabled: boolean): void {
  localStorage.setItem(STORAGE_SOUND, enabled ? '1' : '0')
}

export function seedDailyScores(): ScoreEntry[] {
  const day = todayKey()
  const existing = safeParse(localStorage.getItem(scoresKey(day)))
  if (existing.length > 0) return sortScores(existing)
  if (localStorage.getItem(seededKey(day)) === '1') return []

  const now = Date.now()
  const seeded: ScoreEntry[] = SAMPLE_SCORES.map((sample, index) => ({
    ...sample,
    id: `sample-${day}-${sample.tag}`,
    at: now - (index + 1) * 60_000,
  }))
  localStorage.setItem(scoresKey(day), JSON.stringify(seeded))
  localStorage.setItem(seededKey(day), '1')
  return sortScores(seeded)
}

export function loadDailyScores(): ScoreEntry[] {
  seedDailyScores()
  return sortScores(safeParse(localStorage.getItem(scoresKey())))
}

export function saveDailyScore(entry: Omit<ScoreEntry, 'id' | 'at'>): ScoreEntry[] {
  const scores = loadDailyScores()
  const next: ScoreEntry = {
    ...entry,
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
  }
  const merged = sortScores([...scores, next]).slice(0, 50)
  localStorage.setItem(scoresKey(), JSON.stringify(merged))
  return merged
}

export function resetDailyScores(): ScoreEntry[] {
  const day = todayKey()
  localStorage.removeItem(scoresKey(day))
  localStorage.removeItem(seededKey(day))
  return seedDailyScores()
}

export function dailyTopScore(): number {
  return loadDailyScores()[0]?.score ?? 0
}

export function exportScoresCsv(entries = loadDailyScores()): string {
  const header = 'rank,tag,score,position,kos,near_misses,top_speed_mph,rank_badge,sample,timestamp'
  const rows = sortScores(entries).map((entry, index) =>
    [
      index + 1,
      entry.tag,
      entry.score,
      entry.position,
      entry.kos,
      entry.nearMisses,
      Math.round(entry.topSpeedMph),
      entry.rank,
      entry.sample ? 'yes' : 'no',
      new Date(entry.at).toISOString(),
    ].join(','),
  )
  return [header, ...rows].join('\n')
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function isRank(value: string): value is Rank {
  return value === 'S+' || value === 'S' || value === 'A' || value === 'B' || value === 'C'
}
