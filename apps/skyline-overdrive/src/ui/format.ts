export const points = (value: number) => Math.round(value).toLocaleString('en-US')

export function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, '0')}`
}

/** "st", "nd", "rd" or "th". */
export function ordinal(place: number): string {
  const teen = place % 100 > 10 && place % 100 < 14
  return teen ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th')
}
