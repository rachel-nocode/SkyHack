import type { Goal } from './goal'
import type { Race } from './race'
import { LANES, type Course } from './track'

/** Out for the view: an empty road, nobody to beat, and nowhere to be. */
export class Outing implements Goal {
  readonly kind = 'outing'
  readonly won = false
  readonly lost = false
  readonly lineup = []
  /** Metres a second. A good 60 miles an hour, which is walking pace for this bike. */
  readonly cruise = 27
  private readonly from: number

  constructor(from: number) {
    this.from = from
  }

  setUp(race: Race): void {
    race.traffic.crowd = 0
    for (const pickup of race.pickups) pickup.taken = true
    Object.assign(race.player, { s: this.from, x: LANES[1], v: this.cruise })
    race.begin()
  }

  attackers(): number {
    return 0
  }

  step(): void {}
}

/** A quiet ride along a road, starting this many metres past the start line. */
export const outingOn = (course: Course, from: number) => ({ course, goal: () => new Outing(from) })
