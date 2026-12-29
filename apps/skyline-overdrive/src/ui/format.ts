import type { RaceStats } from '../sim/quick-race'
import { ROSTER } from '../sim/roster'

export const points = (value: number) => Math.round(value).toLocaleString('en-US')

export function clock(seconds: number): string {
  // Rounded first, so 59.97 becomes 1:00.0 and never 0:60.0.
  const tenths = Math.round(seconds * 10)
  const minutes = Math.floor(tenths / 600)
  return `${minutes}:${((tenths - minutes * 600) / 10).toFixed(1).padStart(4, '0')}`
}

/** "st", "nd", "rd" or "th". */
export function ordinal(place: number): string {
  const teen = place % 100 > 10 && place % 100 < 14
  return teen ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th')
}

/** What to say about each kind of finish. Kind, but honest. */
export function verdict({ place, knockouts }: Pick<RaceStats, 'place' | 'knockouts'>): string {
  if (place === 1 && knockouts === ROSTER.length) return 'Nobody left standing.'
  if (place === 1) return 'You own the skyline.'
  if (knockouts >= 4) return 'They will remember you.'
  if (place <= 3) return 'So close to the front.'
  return 'The road is still there. Go again.'
}
