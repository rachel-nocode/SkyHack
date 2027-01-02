import { champion } from '../src/play/scores'
import { AREAS, deliveryThrough } from '../src/sim/areas'
import { NEON } from '../src/sim/areas/neon'
import type { PowerId } from '../src/sim/powers'
import { quickRace } from '../src/sim/quick-race'
import { Race } from '../src/sim/race'
import type { Outing } from './playback'

export interface Trip extends Outing {
  name: string
  /** Seconds to keep watching after the line, while the rider celebrates. */
  afterwards?: number
}

/** With the champion's ghost along, the way anyone else rides it. */
const RACE = quickRace(champion())
/** Every area but the first is reached at full speed, out of the cloud behind the last gate. */
const ARRIVING = { ...new Race(1).kit, v: 60 }
/** What the rider has picked up by then. Shared out so that each power is seen on one of the rides. */
const PICKED: readonly PowerId[][] = [[], ['wire', 'ram', 'dynamo'], ['boots', 'spikes', 'guard'], ['arm', 'fuse', 'magnet'], ['wire', 'ram', 'guard', 'magnet']]

/** Every ride there is, for the pages that check them all. */
export const TRIPS: readonly Trip[] = [
  { name: 'Quick race, expert', seed: 44, skill: 0.95, ride: RACE },
  { name: 'Quick race, beginner', seed: 7, skill: 0.35, ride: RACE },
  ...AREAS.map((area, i) => ({
    name: area.name, seed: 7, skill: 0.85, afterwards: area.arrival && 14,
    ride: deliveryThrough(area, { kit: i > 0 ? ARRIVING : undefined, powers: PICKED[i] }),
  })),
  // The road with the most lights, and the powers that add the most.
  { name: 'Neon Quarter, all the buttons', seed: 11, skill: 0.6, hammers: true, ride: deliveryThrough(NEON, { kit: ARRIVING, powers: ['wire', 'ram', 'fuse', 'dynamo'] }) },
]
