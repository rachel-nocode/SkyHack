import { approach, lerp, smoothstep } from '../sim/math'
import type { Side } from '../sim/rider'
import { ROAD_HALF_WIDTH } from '../sim/track'
import type { Vehicle } from '../sim/traffic'
import type { RoadSpot } from './ribbon'

/** One picture: where the camera is on the road, what it looks at, and through which lens. */
export interface View {
  eye: RoadSpot
  look: RoadSpot
  fov: number
  roll: number
}

/** Something big enough to block the picture. */
export type Solid = Pick<Vehicle, 's' | 'x' | 'halfWidth' | 'halfLength' | 'height'>

/** As far to the side as a camera may go without being inside the barrier. */
export const WALL = ROAD_HALF_WIDTH - 0.35

export const createView = (): View => ({ eye: { s: 0, x: 0, h: 2 }, look: { s: 8, x: 0, h: 1 }, fov: 65, roll: 0 })

/** Works on every number in a view, together with the same number in another one. */
function combine(view: View, other: View, blend: (mine: number, theirs: number) => number): void {
  for (const part of ['eye', 'look'] as const) {
    for (const axis of ['s', 'x', 'h'] as const) view[part][axis] = blend(view[part][axis], other[part][axis])
  }
  view.fov = blend(view.fov, other.fov)
  view.roll = blend(view.roll, other.roll)
}

/** Moves `view` towards `other`: 0 leaves it alone, 1 copies the other. */
export const mixView = (view: View, other: View, share: number): void => combine(view, other, (mine, theirs) => lerp(mine, theirs, share))

export const addView = (view: View, other: View, amount: number): void => combine(view, other, (mine, theirs) => mine + theirs * amount)

/** How far the camera is behind or in front of a vehicle. Below zero they are side by side. */
const apart = (eye: RoadSpot, { s, halfLength }: Solid) => Math.abs(eye.s - s) - halfLength

/** From this far behind a vehicle, the rider has already picked a side to go by. */
const PASSING = 3.6
/** Air between the camera and the side or the roof of a vehicle. */
const AIR = { side: 0.45, roof: 0.7 }
/** How many times a second the camera could change over to the other side. */
const CHANGE = 1.5

/** How the camera gets by one vehicle: the side it is on, from -1 to 1. In between it is on its way over the roof. */
interface Way {
  side: Side
  at: number
}

/** The side of a vehicle where the rider is, if the camera fits in there too. */
function riderSide(rider: RoadSpot, { x, halfWidth }: Solid): Side {
  const side = rider.x < x ? -1 : 1
  return side * x + halfWidth + AIR.side > WALL ? (-side as Side) : side
}

/**
 * Follows a rider past traffic without ending up inside it: the camera goes by on the side the rider took.
 * When they cross over in front of a truck, it hops over the roof, or the truck would be between them.
 */
export class Overtaking {
  private readonly ways = new WeakMap<Solid, Way>()

  pass(eye: RoadSpot, rider: RoadSpot, vehicles: readonly Solid[], dt: number): void {
    for (const vehicle of vehicles) {
      const gap = apart(eye, vehicle)
      if (gap > PASSING) {
        this.ways.delete(vehicle)
        continue
      }
      const { x, halfWidth, height } = vehicle
      const side = riderSide(rider, vehicle)
      const way = this.ways.get(vehicle) ?? { side, at: side }
      this.ways.set(vehicle, way)
      // Right in front of its nose either side will do, so there is no need to change over yet.
      if (Math.abs(rider.x - x) > halfWidth * 0.7) way.side = side
      way.at = approach(way.at, way.side, dt * CHANGE * 2)
      const close = smoothstep(PASSING, 0.4, gap)
      const over = smoothstep(1, 0.5, Math.abs(way.at)) * close
      eye.h = lerp(eye.h, Math.max(eye.h, height + AIR.roof), over)
      const beside = smoothstep(height + 0.5, height, eye.h)
      const clear = halfWidth + AIR.side
      const across = lerp(Math.min(eye.x, x - clear), Math.max(eye.x, x + clear), smoothstep(-0.5, 0.5, way.at))
      eye.x = lerp(eye.x, across, close * beside)
    }
  }
}

/** High enough to pass over any vehicle the camera is about to run into. */
export function heightOver(eye: RoadSpot, vehicles: readonly Solid[]): number {
  return vehicles.reduce((highest, vehicle) => {
    const { x, halfWidth, height } = vehicle
    const near = smoothstep(6, 1, apart(eye, vehicle)) * smoothstep(1.5, 0.7, Math.abs(eye.x - x) - halfWidth)
    return Math.max(highest, lerp(eye.h, Math.max(eye.h, height + AIR.roof), near))
  }, eye.h)
}
