import { SKYLINE } from './courses'
import type { Goal } from './goal'
import type { Race, Ride, RideStats } from './race'
import { FIELD_SIZE, ROSTER } from './roster'
import { rankFor, type Rank } from './score'
import { LANES } from './track'

export interface RaceStats extends RideStats {
  rank: Rank
  place: number
}

const TIME_LIMIT = 150

/** Eight riders, one road, first over the line. It takes about 80 seconds, so a queue keeps moving. */
export class QuickRace implements Goal {
  readonly kind = 'race'
  readonly lost = false
  readonly lineup = [ROSTER]
  place = FIELD_SIZE
  stats: RaceStats | null = null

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

  step(race: Race): void {
    const { player, rivals, track, time } = race
    const place = rivals.filter((rival) => rival.state !== 'down' && rival.s > player.s).length + 1
    if (place !== this.place) {
      race.emit({ type: 'place', place, gained: place < this.place })
      this.place = place
    }
    if (player.s < track.course.length && time < TIME_LIMIT) return
    race.score.finish(place, time)
    this.stats = { ...race.finish(), rank: rankFor(race.score.total, place), place }
  }
}

export const QUICK_RACE: Ride = { course: SKYLINE, goal: () => new QuickRace() }
