import { lerp, smoothstep } from '../sim/math'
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

/** Follows a rider past traffic without ending up inside it: the camera goes by on the side the rider took. */
export class Overtaking {
  private readonly sides = new WeakMap<Solid, Side>()

  pass(eye: RoadSpot, riderX: number, vehicles: readonly Solid[]): void {
    for (const vehicle of vehicles) {
      const gap = apart(eye, vehicle)
      if (gap > PASSING) {
        this.sides.delete(vehicle)
        continue
      }
      const { x, halfWidth, height } = vehicle
      const side = this.sides.get(vehicle) ?? (riderX < x ? -1 : 1)
      this.sides.set(vehicle, side)
      const short = halfWidth + 0.45 - side * (eye.x - x)
      if (short > 0) eye.x += side * short * smoothstep(PASSING, 0.4, gap) * smoothstep(height + 0.5, height, eye.h)
    }
  }
}

/** High enough to pass over any vehicle the camera is about to run into. */
export function heightOver(eye: RoadSpot, vehicles: readonly Solid[]): number {
  return vehicles.reduce((highest, vehicle) => {
    const { x, halfWidth, height } = vehicle
    const near = smoothstep(6, 1, apart(eye, vehicle)) * smoothstep(1.5, 0.7, Math.abs(eye.x - x) - halfWidth)
    return Math.max(highest, lerp(eye.h, Math.max(eye.h, height + 0.7), near))
  }, eye.h)
}
