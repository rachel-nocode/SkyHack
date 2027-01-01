import type { StretchId } from '../sim/track'
import type { Shape } from '../start-picture'
import afterdark from './backdrops/afterdark.webp'
import atrium from './backdrops/atrium.webp'
import dawn from './backdrops/dawn.webp'
import foundry from './backdrops/foundry.webp'
import golden from './backdrops/golden.webp'
import neon from './backdrops/neon.webp'
import rustworks from './backdrops/rustworks.webp'
import thunderhead from './backdrops/thunderhead.webp'
import titleTall from './backdrops/title-tall.webp'
import titleWide from './backdrops/title-wide.webp'

/** Photos taken in the game, one for every stretch of road, with the rider on the right. They cost nothing to show. */
export const BACKDROPS: Record<StretchId, string> = { golden, atrium, thunderhead, afterdark, rustworks, foundry, neon, dawn }

/** The start screen itself, before it moves. */
export const TITLE_PHOTOS: Record<Shape, string> = { wide: titleWide, tall: titleTall }
