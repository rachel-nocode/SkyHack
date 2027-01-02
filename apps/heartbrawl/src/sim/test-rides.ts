import { Autopilot } from './autopilot'
import type { RaceEvent, RaceEventType } from './events'
import { ACROSS, ALONG, notesIn, type GhostRide } from './ghost'
import { NEUTRAL_INPUT, Race, type RaceInput, type Ride } from './race'
import { VEHICLE_SHAPES, type Vehicle } from './traffic'

/** For the tests only: rides that go by as fast as the computer can count. */

export const FRAME = 1 / 60
const LONGEST_RIDE = 240

/** Lets the robot ride from the first second to the last. */
export function rideOut(seed: number, skill: number, ride?: Ride) {
  const race = new Race(seed, ride)
  const pilot = new Autopilot(skill, seed + 1)
  const events: RaceEvent[] = []
  for (let i = 0; i < LONGEST_RIDE / FRAME && race.phase !== 'finished'; i += 1) {
    race.step(FRAME, pilot.drive(race, FRAME))
    events.push(...race.drainEvents())
  }
  return { race, events, count: (type: RaceEventType) => events.filter((event) => event.type === type).length }
}

/** A recording of nobody: one speed after another, straight down the middle. Pairs of seconds and metres a second. */
export function madeUp(...legs: ReadonlyArray<readonly [seconds: number, speed: number]>): GhostRide {
  const seconds = legs.reduce((sum, leg) => sum + leg[0], 0)
  const along = [0]
  // The last note is just past the finish.
  for (const [length, speed] of [...legs, [ALONG.every, legs[legs.length - 1][1]]]) {
    for (let t = 0; t < length; t += ALONG.every) along.push(along[along.length - 1] + (speed * ALONG.every) / ALONG.step)
  }
  return { tag: 'BOB', seconds, along: along.map(Math.round), across: Array(notesIn(seconds, ACROSS)).fill(0), returns: [] }
}

/** Keeps the same buttons down for a while, and hands over everything that happened. */
export function hold(race: Race, input: Partial<RaceInput>, seconds: number): RaceEvent[] {
  const events: RaceEvent[] = []
  for (let t = 0; t < seconds; t += FRAME) {
    race.step(FRAME, { ...NEUTRAL_INPUT, ...input })
    events.push(...race.drainEvents())
  }
  return events
}

/** Taps a button once, and then lets go of everything. */
export function tap(race: Race, button: 'strike' | 'kick' | 'overdrive', seconds: number): RaceEvent[] {
  return [...hold(race, { [button]: true }, FRAME / 2), ...hold(race, {}, seconds)]
}

/** Takes everybody else off the road, now and for good. */
export function emptyRoad({ traffic }: Race): void {
  traffic.vehicles.length = 0
  traffic.step = () => {}
}

/** Puts a slow van in the player's way, this many metres ahead. */
export function park({ player, traffic }: Race, ahead: number): Vehicle {
  const { halfLength, halfWidth, height } = VEHICLE_SHAPES.van
  const vehicle: Vehicle = { id: 99, kind: 'van', s: player.s + ahead, x: player.x, v: 20, halfLength, halfWidth, height, passed: false, paint: 0 }
  traffic.vehicles.push(vehicle)
  return vehicle
}
