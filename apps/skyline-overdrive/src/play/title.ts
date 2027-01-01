import type { CameraMode } from '../render/chase-camera'
import { AREAS, deliveryThrough } from '../sim/areas'
import { quickRace } from '../sim/quick-race'
import { NEUTRAL_INPUT, type Race, type RaceInput } from '../sim/race'
import type { Film } from './film'
import { newRace } from './new-race'

/** How fast the bike on the start screen is, in the moment that is held still. */
const SPEED = 50

/** The picture on the start screen: the next ride, held still right behind the box with the heart. On the word go it simply goes on. */
export class Title implements Film {
  /** It stays for as long as it takes. */
  readonly over = false
  private readonly losses: (area: number) => number
  private set = false

  /** `losses` is how often an area has been lost so far, because the ride that starts from here is a real one. */
  constructor(losses: (area: number) => number) {
    this.losses = losses
  }

  next(area: number | null): Race {
    this.set = false
    const race = newRace({ ...(area === null ? quickRace() : deliveryThrough(AREAS[area], this.losses(area))), waits: true })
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
