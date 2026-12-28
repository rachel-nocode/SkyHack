import type { Rank } from './types'

export function rankForRun(score: number, position: number): Rank {
  if (position === 1 && score >= 18000) return 'S+'
  if (score >= 15000 || position === 1) return 'S'
  if (score >= 11000 || position <= 3) return 'A'
  if (score >= 7000 || position <= 5) return 'B'
  return 'C'
}

export function formatScore(score: number): string {
  return Math.max(0, Math.round(score)).toLocaleString('en-US')
}

export function formatMph(speed: number): string {
  return `${Math.max(0, Math.round(speed))}`
}

export function sanitizeTag(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
}

export function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt))
}
