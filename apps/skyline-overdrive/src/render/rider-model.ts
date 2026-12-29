/** What the game needs to know about the rider sculpted in `art/rider.py`. */

/** What each rider bolts to their helmet, so they are easy to tell apart from behind. See `art/crests.py`. */
export type Crest = 'none' | 'antennae' | 'spikes' | 'tail' | 'block' | 'fins' | 'horns'

export interface BodyShape {
  crest: Crest
  /** 1 is average. The heavyweight is wider everywhere. */
  bulk: number
}

/** Palette for a rider, in the order of the slots in `art/outfit.py`. */
export function suitColors(helmet: string, trim: string, suit: string): string[] {
  return [helmet, trim, suit, '#15171b', '#7b838c', '#07090d', trim, '#c98f6b']
}
