import { describe, expect, it } from 'vitest'
import { Autopilot } from './autopilot'
import { SKYLINE, trackFor } from './courses'
import { ACROSS, ALONG, Ghost, notesIn, type GhostRide } from './ghost'
import { quickRace, type QuickRace, type RaceStats } from './quick-race'
import { Race } from './race'
import { FRAME, madeUp, rideOut } from './test-rides'

interface Moment {
  time: number
  s: number
  x: number
  down: boolean
}

/** Lets the robot ride, and notes where it was after every single step. */
function record(seed: number, skill: number) {
  const race = new Race(seed)
  const pilot = new Autopilot(skill, seed + 1)
  const moments: Moment[] = []
  while (race.phase !== 'finished') {
    race.step(FRAME, pilot.drive(race, FRAME))
    const { time, player: { s, x, state } } = race
    if (time > 0) moments.push({ time, s, x, down: state === 'down' })
  }
  const { stats } = race.goal as QuickRace
  const ride: GhostRide = { tag: 'ACE', ...(stats as RaceStats).recording }
  return { race, ride, moments }
}

/** Plays a ride back and stops at the same moments. */
function replay({ race, ride, moments }: ReturnType<typeof record>) {
  const ghost = new Ghost(ride)
  return moments.map((moment, i) => {
    const seconds = moment.time - (moments[i - 1]?.time ?? 0)
    ghost.step(race.track, seconds)
    const { s, x, h, state } = ghost.rider
    return { moment, seconds, h, off: Math.max(Math.abs(s - moment.s), Math.abs(x - moment.x)), down: state === 'down' }
  })
}

const RIDES = [[1, 0.1], [2, 0.4], [3, 0.7], [4, 1], [7, 0.1], [11, 0.4]] as const

describe('the ghost', () => {
  it('is where the rider was at that moment, to within a metre', () => {
    const spots = RIDES.flatMap(([seed, skill]) => replay(record(seed, skill))).filter(({ moment, down }) => !moment.down && !down)
    expect(spots.length).toBeGreaterThan(20_000)
    // The odd exception is a hard knock, right between two notes.
    expect(spots.filter(({ off }) => off > 1).length).toBeLessThan(spots.length / 1000)
    expect(Math.max(...spots.map(({ off }) => off))).toBeLessThan(2)
  })

  it('goes down where the rider wrecked, and is back at the same moment', () => {
    const rides = RIDES.map(([seed, skill]) => record(seed, skill))
    const wrecks = rides.reduce((sum, { ride }) => sum + ride.returns.length, 0)
    expect(wrecks).toBeGreaterThan(3)
    const apart = rides.flatMap(replay).filter(({ moment, down }) => moment.down !== down)
    // Up to a quarter of a second late, going down and coming back.
    expect(apart.reduce((sum, { seconds }) => sum + seconds, 0)).toBeLessThan(wrecks * 2 * ALONG.every)
  })

  it('takes the ramps, and flies', () => {
    const heights = replay(record(4, 1)).map(({ h }) => h)
    expect(Math.max(...heights)).toBeGreaterThan(3)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0)
  })

  it('is over the line at the end of the ride, and not before', () => {
    const ghost = new Ghost(madeUp([10, 40]))
    ghost.step(trackFor(SKYLINE), 9.9)
    expect(ghost.finished).toBe(false)
    ghost.step(trackFor(SKYLINE), 0.2)
    expect(ghost.finished).toBe(true)
  })

  it('knows when it came past any point of the road', () => {
    const ghost = new Ghost(madeUp([10, 40], [10, 80]))
    expect(ghost.timeAt(0)).toBeCloseTo(0)
    expect(ghost.timeAt(200)).toBeCloseTo(5)
    expect(ghost.timeAt(400)).toBeCloseTo(10)
    expect(ghost.timeAt(800)).toBeCloseTo(15)
    // It never got this far.
    expect(ghost.timeAt(4000)).toBe(20)
  })
})

describe('a race against a ghost', () => {
  it('is the same race as without one', () => {
    const { ride } = record(5, 1)
    const alone = rideOut(6, 0.7)
    const together = rideOut(6, 0.7, quickRace(ride))
    const stats = (goal: unknown) => (goal as QuickRace).stats
    expect({ ...stats(together.race.goal), ghost: null }).toEqual(stats(alone.race.goal))
    expect(together.events.filter(({ type }) => type !== 'ghost')).toEqual(alone.events)
  })

  it('tells when one passes the other, but not who got away first', () => {
    // Off like a rocket, and then nearly standing still until everybody has gone by.
    const { events } = rideOut(6, 0.7, quickRace(madeUp([10, 90], [40, 5], [30, 5])))
    expect(events.filter(({ type }) => type === 'ghost')).toEqual([{ type: 'ghost', ahead: true }])
  })

  it('keeps the ride, so that the next one can race against it', () => {
    const { race } = rideOut(8, 0.7, quickRace(madeUp([80, 50])))
    const { recording, ghost, seconds } = (race.goal as QuickRace).stats as RaceStats
    expect(ghost?.tag).toBe('BOB')
    expect(recording.seconds).toBeCloseTo(seconds, 1)
    expect(recording.along).toHaveLength(notesIn(recording.seconds, ALONG))
    expect(recording.across).toHaveLength(notesIn(recording.seconds, ACROSS))
  })
})
