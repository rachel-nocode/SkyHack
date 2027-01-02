import type { CameraMode } from '../render/chase-camera'

/** Camera angles to cut to, and when, in seconds from the start. */
export type Shots = ReadonlyArray<readonly [after: number, mode: CameraMode]>

/** Works through a list of camera angles. */
export class ShotList {
  time = 0
  private readonly shots: Shots
  private at = 0

  constructor(shots: Shots) {
    this.shots = shots
  }

  /** The angle to cut to, on the frame it should change. */
  next(dt: number): CameraMode | null {
    const { shots, at, time } = this
    this.time += dt
    if (at >= shots.length || time < shots[at][0]) return null
    this.at += 1
    return shots[at][1]
  }
}
