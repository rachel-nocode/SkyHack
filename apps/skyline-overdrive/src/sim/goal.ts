import type { RaceEvent } from './events'
import type { Race } from './race'
import type { Fighter } from './roster'

/** How the bike rides up to the place it was going to, once the ride is over. */
export interface Arrival {
  /** Metres a second at the most. */
  speed: number
  /** How hard it brakes at the end: metres a second, every second. */
  brake: number
}

/**
 * What a ride is about. The race knows how to ride and how to fight.
 * The goal decides who turns up, how hard they press, and when it is over.
 */
export interface Goal {
  /** True once the ride is over and it went well enough for fireworks. */
  readonly won: boolean
  /** True once the ride ended early, short of the finish. */
  readonly lost: boolean
  /** Everyone who turns up, one wave after the other. */
  readonly lineup: ReadonlyArray<readonly Fighter[]>
  /** Metres a second when nothing else is going on, if that is not the usual speed. */
  readonly cruise?: number
  /** For a ride that ends somewhere worth looking at. */
  readonly arrival?: Arrival
  /** True once the ride is over and the road is not. The player keeps the controls, and rides straight on. */
  readonly ridesOn?: boolean
  /** Puts everyone in place before the ride starts. */
  setUp(race: Race): void
  /** The controls go to the player. */
  begin?(race: Race): void
  /** How many foes may attack at the same moment. */
  attackers(race: Race): number
  /** Runs at the end of every step until the ride is over. */
  step(race: Race, dt: number): void
  /** Runs on every step there is, on the way in and after the finish too. */
  tick?(race: Race, dt: number): void
  /** Told about everything that happens. */
  hear?(race: Race, event: RaceEvent): void
}
