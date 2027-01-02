import type { GhostRide } from '../sim/ghost'
import { readRide } from './ghost-link'
import { loadJourney } from './journey'

/** The ride in the address, for whoever opened a link from somebody. When the address changes, the page starts over. */
export const DARE: GhostRide | null = readRide(window.location.hash.slice(1))

/** The road that is most likely to be asked for first: the next area of the story, or the quick race when that is null. */
export const firstRoad = (): number | null => (DARE ? null : loadJourney().area)
