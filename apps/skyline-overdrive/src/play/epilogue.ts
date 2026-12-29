import type { CameraMode } from '../render/chase-camera'
import { AREAS } from '../sim/areas'
import { outingOn } from '../sim/outing'
import { NEUTRAL_INPUT, Race, type RaceInput } from '../sim/race'
import type { Film } from './film'
import { ShotList, type Shots } from './shots'

/** The road where it all began, and the part of it with the sun straight ahead, in metres. */
const { course } = AREAS[0]
const FROM = 2130
const TO = 3900
const SHOTS: Shots = [[0, 'stroll'], [15, 'side'], [23, 'front'], [31, 'sky'], [39, 'stroll'], [54, 'kerb'], [58, 'side']]
/** Drifts over to the next lane and back, with this much of the handlebars, this many times a second. It stays clear of the boost pads that way. */
const SWAY = { steer: -0.121, pace: 0.1176 } as const

/** The last scene of the story: two people out for a ride. */
export class Epilogue implements Film {
  private race!: Race
  private time = 0
  private shots = new ShotList([])

  next(): Race {
    this.race = new Race(1, outingOn(course, FROM))
    this.time = 0
    this.shots = new ShotList(SHOTS)
    return this.race
  }

  get over(): boolean {
    return this.race.player.s > TO
  }

  drive(dt: number): RaceInput {
    this.time += dt
    return { ...NEUTRAL_INPUT, steer: SWAY.steer * Math.sin(this.time * SWAY.pace * Math.PI * 2) }
  }

  cue(dt: number): CameraMode | null {
    return this.shots.next(dt)
  }
}
