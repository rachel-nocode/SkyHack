import { SKYLINE } from './courses'
import type { RaceEvent } from './events'
import { Ghost, Recorder, type GhostRide, type Recording } from './ghost'
import type { Goal } from './goal'
import type { Race, Ride, RideStats } from './race'
import { FIELD_SIZE, ROSTER } from './roster'
import { rankFor, type Rank } from './score'
import { LANES } from './track'

export interface RaceStats extends RideStats {
  rank: Rank
  place: number
  /** The whole ride, for whoever wants to race against it. */
  recording: Recording
  /** Whoever this one was raced against. */
  ghost: GhostRide | null
}

const TIME_LIMIT = 150
/** The lead has to be this many metres before the ghost counts as passed. */
const CLEAR = 3

/**
 * Eight riders, one road, first over the line. It takes about 80 seconds, so a queue keeps moving.
 * The ghost of an earlier ride can come along. It is only made of light: nobody can touch it, and it touches nobody.
 */
export class QuickRace implements Goal {
  readonly kind = 'race'
  readonly lost = false
  readonly lineup = [ROSTER]
  readonly ghost: Ghost | null
  place = FIELD_SIZE
  stats: RaceStats | null = null
  private readonly recorder = new Recorder()
  /** Whether the player leads the ghost. Null until one of them gets away from the start. */
  private leading: boolean | null = null

  constructor(ride: GhostRide | null) {
    this.ghost = ride && new Ghost(ride)
  }

  get won(): boolean {
    return this.stats !== null && this.place <= 3
  }

  setUp(race: Race): void {
    race.player.x = LANES[1]
    ROSTER.forEach((fighter, i) => {
      const rival = race.addRival(fighter, fighter)
      rival.s = 7 + i * 5.5
      rival.x = LANES[(i + 2) % LANES.length]
    })
  }

  begin(race: Race): void {
    race.player.v = 24
    for (const rival of race.rivals) rival.v = 34
  }

  /** Rivals take turns, so a crowd is tense but fair. */
  attackers(race: Race): number {
    return race.player.s > 1900 ? 2 : 1
  }

  tick(race: Race, dt: number): void {
    this.ghost?.step(race.track, dt)
  }

  hear(race: Race, event: RaceEvent): void {
    if (event.type === 'respawn') this.recorder.comeBack(race.time)
  }

  step(race: Race): void {
    const { player, rivals, track, time } = race
    const place = rivals.filter((rival) => rival.state !== 'down' && rival.s > player.s).length + 1
    if (place !== this.place) {
      race.emit({ type: 'place', place, gained: place < this.place })
      this.place = place
    }
    this.recorder.follow(player, time)
    if (this.ghost) this.compare(race, player.s - this.ghost.rider.s)
    if (player.s < track.course.length && time < TIME_LIMIT) return
    const recording = this.recorder.finish(player, time)
    race.score.finish(place, time)
    this.stats = { ...race.finish(), rank: rankFor(race.score.total, place), place, recording, ghost: this.ghost?.ride ?? null }
  }

  private compare(race: Race, lead: number): void {
    const leading = lead > 0
    if (leading === this.leading || Math.abs(lead) < CLEAR) return
    if (this.leading !== null) race.emit({ type: 'ghost', ahead: leading })
    this.leading = leading
  }
}

/** The quick race, against the ghost of an earlier ride if there is one. */
export const quickRace = (ride: GhostRide | null = null): Ride => ({ course: SKYLINE, goal: () => new QuickRace(ride) })
export const QUICK_RACE = quickRace()

/** Whoever rides along without really being there. */
export const ghostOf = ({ goal }: Race): Ghost | null => (goal.kind === 'race' ? goal.ghost : null)
