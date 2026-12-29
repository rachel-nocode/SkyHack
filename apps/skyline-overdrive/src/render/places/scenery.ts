import type { MoodStop } from '../atmosphere'
import type { AirshipRoute } from './airships'
import type { CityPlan } from './city'
import type { Site } from './site'

/** The colour of a light: red, green and blue, as strong as the light itself. */
export type Tone = readonly [red: number, green: number, blue: number]

/** How a road lights itself. */
export interface RoadLights {
  street: Tone
  /** Bridges have no street lamps. This is what their glowing cables throw on the road, and the paint each bridge has on them. */
  cables: Tone
  cablePaint: readonly number[]
  /** The light strips on the barriers, by day, in a storm and in the dark. The last one takes over further along. */
  strips: { day: Tone; storm: Tone; dark: Tone; late: Tone; turn: readonly [from: number, to: number] }
}

/** Lamps in a row under the roof of a hall, close enough to light the riders. */
export interface HallLamps {
  gap: number
  height: number
  power: number
  tone: Tone
}

/**
 * What makes one road look like itself: its weather, its lights, and what stands around it.
 * The shape of the road, with its bridges, gaps and halls, comes from its course.
 */
export interface Scenery {
  moods: readonly MoodStop[]
  lights: RoadLights
  hall?: HallLamps
  city: CityPlan
  airships: readonly AirshipRoute[]
  /** Puts up everything that only this road has. */
  furnish: (site: Site) => void
}
