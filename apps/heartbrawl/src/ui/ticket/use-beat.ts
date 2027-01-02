import { useState, type CSSProperties } from 'react'
import { BEAT, pulseNow } from '../../start-picture'

/** Lets an animation on the page join in exactly where the heart is in its beat. */
export function useBeat(): CSSProperties {
  const [style] = useState(() => ({ '--beat': `${BEAT}s`, '--fell': `${-pulseNow() * BEAT}s` } as CSSProperties))
  return style
}
