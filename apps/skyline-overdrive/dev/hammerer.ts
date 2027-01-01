import type { Autopilot } from '../src/sim/autopilot'
import type { Race, RaceInput } from '../src/sim/race'

/** How often a second each button goes down. Few people are faster than that. */
const PRESSES = 6

/**
 * Somebody who presses every button as fast as they can, like an excited child at a booth. Only the steering is the
 * autopilot's. Nothing else shows as many things at once.
 */
export class Hammerer {
  private readonly pilot: Autopilot
  private presses = 0

  constructor(pilot: Autopilot) {
    this.pilot = pilot
  }

  drive(race: Race, dt: number): RaceInput {
    const input = this.pilot.drive(race, dt)
    const before = Math.floor(this.presses)
    this.presses += dt * PRESSES
    const press = Math.floor(this.presses)
    const down = race.phase === 'racing' && press > before
    const kick = press % 4 === 0
    return { ...input, nitro: this.presses % 1 < 0.5, strike: down && !kick, kick: down && kick, overdrive: down }
  }
}
