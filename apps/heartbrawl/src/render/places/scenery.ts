import type { MoodId, MoodStop } from '../atmosphere'
import type { HallId } from '../halls'
import type { AirshipRoute } from './airships'
import type { BridgeStyle } from './bridges'
import type { CityPlan } from './city'
import type { Site } from './site'

/** The colour of a light: red, green and blue, as strong as the light itself. */
export type Tone = readonly [red: number, green: number, blue: number]

/** How a road lights itself. */
export interface RoadLights {
  street: Tone
  /** Bridges have no street lamps. This is what they throw on the road themselves. */
  bridge: Tone
  /** The light strips on the barriers, by day, in a storm and in the dark. The last one takes over further along. */
  strips: { day: Tone; storm: Tone; dark: Tone; late: Tone; turn: readonly [from: number, to: number] }
}

/** How a simple hall is lit: lamps in a row, close enough to light the riders, and light from all around. */
export interface HallLight {
  gap: number
  height: number
  /** Metres from the middle of the road. The lamps hang left and right in turn. */
  aside: number
  power: number
  tone: Tone
  /** What fills the whole hall. `lift` is how much more of it comes from above than from below. */
  glow: Tone
  lift: number
}

/**
 * What makes one road look like itself: its weather, its lights, and what stands around it.
 * The shape of the road, with its bridges, gaps and halls, comes from its course.
 */
export interface Scenery {
  moods: readonly MoodStop[]
  /** The weather behind the gate at the end, if there is another road there. */
  next?: MoodId
  lights: RoadLights
  hall?: HallLight
  /** A hall that brings its own light, for a road that leads into one of those. */
  interior?: HallId
  /** What its bridges look like. A road with more bridges than this starts over. */
  bridges: readonly BridgeStyle[]
  city: CityPlan
  airships: readonly AirshipRoute[]
  /** Puts up everything that only this road has. */
  furnish: (site: Site) => void
}
