import type { CameraMode } from '../render/chase-camera'
import { AREAS, deliveryThrough } from '../sim/areas'
import { Autopilot } from '../sim/autopilot'
import type { AreaId } from '../sim/delivery'
import { QUICK_RACE } from '../sim/quick-race'
import { NEUTRAL_INPUT, Race, type RaceInput } from '../sim/race'
import type { Film } from './film'
import { ShotList, type Shots } from './shots'

interface Clip {
  /** Which ride to replay. The same number always gives the same ride. */
  seed: number
  /** Metres along the road to come in at. */
  from: number
  seconds: number
  shots: Shots
}

const CHASE: Shots = [[0, 'chase']]

/**
 * The best moments from a few hundred simulated rides, cut like a trailer. The first one on every road comes early,
 * because it has to be ready first. The next one always shows an overdrive.
 */
const CLIPS: Record<AreaId | 'race', readonly Clip[]> = {
  race: [
    { seed: 24, from: 100, seconds: 7, shots: CHASE },
    { seed: 278, from: 1041, seconds: 7, shots: CHASE },
    { seed: 166, from: 2599, seconds: 7, shots: CHASE },
    { seed: 26, from: 2923, seconds: 7, shots: CHASE },
    { seed: 246, from: 3893, seconds: 7, shots: CHASE },
    { seed: 22, from: 3600, seconds: 7, shots: CHASE },
  ],
  golden: [
    { seed: 43, from: 28, seconds: 8, shots: CHASE },
    { seed: 130, from: 1558, seconds: 7, shots: CHASE },
    { seed: 222, from: 1383, seconds: 7, shots: CHASE },
    { seed: 64, from: 2908, seconds: 7, shots: CHASE },
  ],
  thunderhead: [
    { seed: 1, from: 115, seconds: 7, shots: CHASE },
    { seed: 171, from: 1865, seconds: 9, shots: CHASE },
    { seed: 2, from: 3043, seconds: 7, shots: CHASE },
  ],
  rustworks: [
    { seed: 33, from: 28, seconds: 7, shots: CHASE },
    { seed: 84, from: 2152, seconds: 7, shots: CHASE },
    { seed: 17, from: 1534, seconds: 7, shots: CHASE },
  ],
  neon: [
    { seed: 56, from: 24, seconds: 7, shots: CHASE },
    { seed: 109, from: 1692, seconds: 9, shots: CHASE },
    { seed: 146, from: 2933, seconds: 7, shots: CHASE },
  ],
  dawn: [
    { seed: 172, from: 110, seconds: 8, shots: CHASE },
    { seed: 37, from: 276, seconds: 7, shots: CHASE },
    { seed: 114, from: 3830, seconds: 8, shots: CHASE },
  ],
}
const SKILL = 0.88
const STEP = 1 / 60

/** A reel of the game playing itself, for the start screen when nobody is there, and behind the results. */
export class Attract implements Film {
  private race!: Race
  private pilot!: Autopilot
  private clips: readonly Clip[] = []
  private at = 0
  private shots = new ShotList([])

  /** Cuts to the next clip on the road through an area, or on the quick race. The ride is played up to that moment without being drawn. */
  next(area: number | null): Race {
    const place = area === null ? null : AREAS[area]
    const clips = CLIPS[place?.id ?? 'race']
    this.at = clips === this.clips ? (this.at + 1) % clips.length : 0
    this.clips = clips
    const { seed, from, shots } = clips[this.at]
    this.race = new Race(seed, place ? deliveryThrough(place) : QUICK_RACE)
    this.pilot = new Autopilot(SKILL, seed)
    while (this.race.player.s < from) this.race.step(STEP, this.pilot.drive(this.race, STEP))
    this.race.drainEvents()
    this.shots = new ShotList(shots)
    return this.race
  }

  get over(): boolean {
    return this.shots.time > this.clips[this.at].seconds
  }

  /** True once every clip on this road has been shown. */
  get through(): boolean {
    return this.over && this.at === this.clips.length - 1
  }

  drive(dt: number): RaceInput {
    return this.race.phase === 'racing' ? this.pilot.drive(this.race, dt) : NEUTRAL_INPUT
  }

  cue(dt: number): CameraMode | null {
    return this.shots.next(dt)
  }
}
