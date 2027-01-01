import type { Show } from '../src/render/show'
import { Autopilot } from '../src/sim/autopilot'
import type { RaceEvent, RaceEventType } from '../src/sim/events'
import { NEUTRAL_INPUT, Race, type RaceInput, type Ride } from '../src/sim/race'
import { Hammerer } from './hammerer'

export const STEP = 1 / 60
/** What the picture has to know about even while nobody is looking, or it would show people who are not there, or miss the cold of overdrive. */
const SHOWN_ANYWAY: ReadonlySet<RaceEventType> = new Set(['knockout', 'wreck', 'respawn', 'go', 'overdrive'])

export interface Outing {
  seed: number
  /** 1 rides like a champion. Low numbers get hit a lot. */
  skill: number
  /** The quick race, unless there is another ride to go on. */
  ride?: Ride
  /** Presses every button all the time. */
  hammers?: boolean
}

/** A race that rides itself, one fixed step at a time, with the picture following along. */
export class Playback {
  readonly race: Race
  readonly show: Show
  private readonly pilot: Autopilot | Hammerer

  constructor(show: Show, { seed, skill, ride, hammers }: Outing) {
    this.show = show
    this.race = new Race(seed, ride)
    const pilot = new Autopilot(skill, seed)
    this.pilot = hammers ? new Hammerer(pilot) : pilot
    show.enter(this.race)
    show.camera.switchTo(this.race.phase === 'grid' ? 'grid' : 'chase', true)
  }

  /** Moves on one step and says what happened. The autopilot rides, unless there are controls to hold. */
  step(controls?: Partial<RaceInput>): RaceEvent[] {
    const { race, show } = this
    const input = controls ? { ...NEUTRAL_INPUT, ...controls } : this.pilot.drive(race, STEP)
    race.step(STEP, input)
    const events = race.drainEvents()
    for (const event of events) show.handle(event, race)
    show.update(race, input, STEP)
    return events
  }

  /** Moves on one step without working out the picture. Much quicker, but trails and smoke need a second to catch up. */
  skip(): void {
    const { race, show } = this
    race.step(STEP, this.pilot.drive(race, STEP))
    for (const event of race.drainEvents()) {
      if (SHOWN_ANYWAY.has(event.type)) show.handle(event, race)
      if (event.type === 'go') show.camera.switchTo('chase', true)
    }
  }
}
