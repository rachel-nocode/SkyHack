import type { CameraMode } from '../render/chase-camera'
import type { Race, RaceInput } from '../sim/race'

/** Rides that play by themselves behind the menus, with their own camera work. */
export interface Film {
  /** True once this ride has been on for long enough. */
  readonly over: boolean
  /** The next ride. `area` is the one that the menus are about, or null for the quick race. */
  next(area: number | null): Race
  drive(dt: number): RaceInput
  /** The camera angle to cut to, on the frame it should change. */
  cue(dt: number): CameraMode | null
}
