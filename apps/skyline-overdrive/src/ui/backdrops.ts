import type { StretchId } from '../sim/track'
import afterdark from './backdrops/afterdark.webp'
import atrium from './backdrops/atrium.webp'
import golden from './backdrops/golden.webp'
import thunderhead from './backdrops/thunderhead.webp'

/** Photos taken in the game, one for every stretch of road. They cost nothing to show. */
export const BACKDROPS: Record<StretchId, string> = {
  golden, atrium, thunderhead, afterdark, rustworks: thunderhead, foundry: thunderhead, neon: afterdark, dawn: golden,
}
