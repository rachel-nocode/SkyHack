import type { CameraMode } from '../render/chase-camera'
import { Autopilot } from '../sim/autopilot'
import { NEUTRAL_INPUT, Race, type RaceInput } from '../sim/race'

interface Clip {
  /** Which race to replay. The same number always gives the same race. */
  seed: number
  /** Metres along the road to come in at. */
  from: number
  seconds: number
  shots: ReadonlyArray<readonly [after: number, mode: CameraMode]>
}

/** The best moments from a few hundred simulated races, cut like a trailer. */
const CLIPS: readonly Clip[] = [
  { seed: 104, from: 114, seconds: 8, shots: [[0, 'chase'], [5.4, 'side']] },
  { seed: 23, from: 2559, seconds: 7.5, shots: [[0, 'front'], [1.5, 'side'], [4, 'chase']] },
  { seed: 127, from: 896, seconds: 8, shots: [[0, 'kerb'], [1.7, 'chase']] },
  { seed: 50, from: 3259, seconds: 9, shots: [[0, 'chase'], [6, 'front']] },
  { seed: 8, from: 1383, seconds: 7, shots: [[0, 'sky'], [2, 'chase']] },
  { seed: 45, from: 2326, seconds: 8, shots: [[0, 'chase'], [5, 'side']] },
]
const SKILL = 0.88
const STEP = 1 / 60

/** A reel of the game playing itself, shown behind the start screen. */
export class Attract {
  race!: Race
  private pilot!: Autopilot
  private clip = -1
  private time = 0
  private shot = 0

  /** Cuts to the next clip. The race is played up to that moment without being drawn. */
  next(): Race {
    this.clip = (this.clip + 1) % CLIPS.length
    const { seed, from } = CLIPS[this.clip]
    this.race = new Race(seed)
    this.pilot = new Autopilot(SKILL, seed)
    while (this.race.player.s < from) this.race.step(STEP, this.pilot.drive(this.race, STEP))
    this.race.drainEvents()
    this.time = 0
    this.shot = 0
    return this.race
  }

  get over(): boolean {
    return this.time > CLIPS[this.clip].seconds
  }

  drive(dt: number): RaceInput {
    this.time += dt
    return this.race.phase === 'racing' ? this.pilot.drive(this.race, dt) : NEUTRAL_INPUT
  }

  /** The camera angle to cut to, on the frame it should change. */
  cue(): CameraMode | null {
    const { shots } = CLIPS[this.clip]
    if (this.shot >= shots.length || this.time < shots[this.shot][0]) return null
    const [, mode] = shots[this.shot]
    this.shot += 1
    return mode
  }
}
