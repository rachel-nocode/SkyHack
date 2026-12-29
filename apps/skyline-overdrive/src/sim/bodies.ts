import { ROAD_HALF_WIDTH } from './track'

/** How much room someone takes up on the road. Sizes run from the middle outwards, in metres. */
export interface Body {
  halfWidth: number
  halfLength: number
  height: number
  /** Next to traffic a rider tucks in, so close calls stay close calls. */
  slim: number
  short: number
  /** Whoever weighs less gets pushed further. A bike with its rider is 1. */
  mass: number
  /** Closest the middle gets to the barrier. */
  edge: number
}

export type RideId = 'bike' | 'car' | 'hauler' | 'rig'

export const BODIES: Record<RideId, Body> = {
  bike: { halfWidth: 0.5, halfLength: 0.95, height: 1.2, slim: 0.34, short: 0.85, mass: 1, edge: ROAD_HALF_WIDTH - 0.55 },
  car: { halfWidth: 1.04, halfLength: 2.45, height: 1.3, slim: 0.96, short: 2.35, mass: 10, edge: ROAD_HALF_WIDTH - 1.15 },
  hauler: { halfWidth: 1.35, halfLength: 5.2, height: 3.3, slim: 1.25, short: 5.1, mass: 40, edge: ROAD_HALF_WIDTH - 1.45 },
  rig: { halfWidth: 1.75, halfLength: 7.3, height: 4.2, slim: 1.65, short: 7.2, mass: 90, edge: ROAD_HALF_WIDTH - 1.85 },
}

export const { bike: BIKE } = BODIES

/** Anything on four wheels or more: it shrugs off a swing, and hurts whoever it drives into. */
export const isHeavy = (body: Body): boolean => body.mass > 1
