import type { CameraMode } from '../render/chase-camera'
import { quickRace } from '../sim/quick-race'
import { NEUTRAL_INPUT, type Race, type RaceInput, type Ride } from '../sim/race'
import type { Film } from './film'
import { newRace } from './new-race'

/** How fast the bike on the start screen is, in the moment that is held still. */
const SPEED = 50

/** The picture on the start screen: the next ride, held still right behind the box with the heart. On the word go it simply goes on. */
export class Title implements Film {
  /** It stays for as long as it takes. */
  readonly over = false
  private readonly rideTo: (area: number) => Ride
  private set = false

  /** `rideTo` knows what somebody brings to an area, because the ride that starts from here is a real one. */
  constructor(rideTo: (area: number) => Ride) {
    this.rideTo = rideTo
  }

  next(area: number | null): Race {
    this.set = false
    const race = newRace({ ...(area === null ? quickRace() : this.rideTo(area)), waits: true })
    race.player.v = SPEED
    return race
  }

  drive(): RaceInput {
    return NEUTRAL_INPUT
  }

  cue(): CameraMode | null {
    if (this.set) return null
    this.set = true
    return 'title'
  }
}
