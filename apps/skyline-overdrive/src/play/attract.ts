import type { CameraMode } from '../render/chase-camera'
import { AREAS, deliveryThrough } from '../sim/areas'
import { Autopilot } from '../sim/autopilot'
import type { AreaId } from '../sim/delivery'
import { QUICK_RACE } from '../sim/quick-race'
import { NEUTRAL_INPUT, Race, type RaceInput } from '../sim/race'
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

/** The best moments from a few hundred simulated rides, cut like a trailer. The first one on every road comes early, because it has to be ready first. */
const CLIPS: Record<AreaId | 'race', readonly Clip[]> = {
  race: [
    { seed: 24, from: 138, seconds: 8, shots: [[0, 'chase'], [6.95, 'side']] },
    { seed: 179, from: 2544, seconds: 7.6, shots: [[0, 'front'], [1.3, 'chase'], [5.6, 'side']] },
    { seed: 101, from: 957, seconds: 8, shots: [[0, 'chase'], [6.1, 'front']] },
    { seed: 173, from: 3255, seconds: 9.4, shots: [[0, 'chase'], [7.5, 'front']] },
    { seed: 233, from: 1446, seconds: 7, shots: [[0, 'sky'], [1.2, 'chase']] },
    { seed: 2, from: 2332, seconds: 9, shots: [[0, 'side'], [1.4, 'chase']] },
  ],
  golden: [
    { seed: 45, from: -40, seconds: 9, shots: CHASE },
    { seed: 93, from: 1314, seconds: 8, shots: CHASE },
    { seed: 6, from: 2108, seconds: 8, shots: [[0, 'side'], [1.1, 'chase']] },
    { seed: 78, from: 696, seconds: 7, shots: [[0, 'chase'], [5.2, 'front']] },
  ],
  thunderhead: [
    { seed: 65, from: 162, seconds: 7, shots: CHASE },
    { seed: 18, from: 2971, seconds: 7, shots: CHASE },
    { seed: 80, from: 1787, seconds: 8, shots: CHASE },
  ],
  rustworks: [
    { seed: 32, from: -40, seconds: 8, shots: CHASE },
    { seed: 4, from: 1920, seconds: 8, shots: CHASE },
    { seed: 81, from: 873, seconds: 7, shots: CHASE },
  ],
  neon: [
    { seed: 77, from: 47, seconds: 8, shots: CHASE },
    { seed: 41, from: 751, seconds: 7, shots: CHASE },
    { seed: 20, from: 2706, seconds: 9, shots: CHASE },
  ],
  dawn: [
    { seed: 66, from: 101, seconds: 8, shots: CHASE },
    { seed: 5, from: 1915, seconds: 9, shots: CHASE },
    { seed: 81, from: 3987, seconds: 7, shots: CHASE },
  ],
}
const SKILL = 0.88
const STEP = 1 / 60

/** A reel of the game playing itself, shown behind the start screen. */
export class Attract {
  race!: Race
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

  drive(dt: number): RaceInput {
    return this.race.phase === 'racing' ? this.pilot.drive(this.race, dt) : NEUTRAL_INPUT
  }

  /** The camera angle to cut to, on the frame it should change. */
  cue(dt: number): CameraMode | null {
    return this.shots.next(dt)
  }
}
