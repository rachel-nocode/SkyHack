import type { Show } from '../src/render/show'
import { Autopilot } from '../src/sim/autopilot'
import type { RaceEvent } from '../src/sim/events'
import { NEUTRAL_INPUT, Race, type RaceInput } from '../src/sim/race'

export const STEP = 1 / 60

/** A race that rides itself, one fixed step at a time, with the picture following along. */
export class Playback {
  readonly race: Race
  readonly show: Show
  private readonly pilot: Autopilot

  constructor(show: Show, seed: number, skill: number) {
    this.show = show
    this.race = new Race(seed)
    this.pilot = new Autopilot(skill, seed)
    show.reset()
    show.camera.switchTo('grid', true)
  }

  /** Moves on one step and says what happened. The autopilot rides, unless there are controls to hold. */
  step(controls?: Partial<RaceInput>): RaceEvent[] {
    const { race, show } = this
    const input = controls ? { ...NEUTRAL_INPUT, ...controls } : this.pilot.drive(race, STEP)
    race.step(STEP, input)
    const events = race.drainEvents()
    for (const event of events) {
      show.handle(event, race)
      if (event.type === 'go') show.camera.switchTo('chase', false)
    }
    show.update(race, input, STEP)
    return events
  }

  /** Moves on one step without working out the picture. Much quicker, but trails and smoke need a second to catch up. */
  skip(): void {
    const { race, show } = this
    race.step(STEP, this.pilot.drive(race, STEP))
    for (const event of race.drainEvents()) {
      if (event.type === 'knockout' || event.type === 'wreck' || event.type === 'respawn' || event.type === 'go') show.handle(event, race)
      if (event.type === 'go') show.camera.switchTo('chase', true)
    }
  }
}
