import { clamp } from './math'
import { createRider, DOWN_SECONDS, EDGE, moveVertically, type Rider } from './rider'
import type { Track } from './track'

/** How often a rider's place gets written down, in seconds, and how exactly, in metres. */
interface Grid {
  every: number
  step: number
}

export const ALONG: Grid = { every: 0.25, step: 0.5 }
export const ACROSS: Grid = { every: 0.125, step: 0.25 }
/** Notes on where across the road, for every one on how far along it. */
const FINER = ALONG.every / ACROSS.every

/** A whole ride through the quick race, written down as small whole numbers. */
export interface Recording {
  seconds: number
  /** How far along the road the rider was, and how far across it. */
  along: readonly number[]
  across: readonly number[]
  /** The notes in `along` at which they were back on the road after a wreck. */
  returns: readonly number[]
}

/** A recording, signed with three letters. */
export interface GhostRide extends Recording {
  tag: string
}

/** How many notes a ride takes. The last one is just past the finish. */
export const notesIn = (seconds: number, { every }: Grid): number => Math.floor(seconds / every) + 2

/** Writes a ride down while it happens. */
export class Recorder {
  private readonly along: number[] = []
  private readonly across: number[] = []
  private readonly returns: number[] = []

  /** After every step. */
  follow({ s, x, v, vx }: Rider, time: number): void {
    if (time >= this.along.length * ALONG.every) note(this.along, ALONG, s, v, time)
    if (time >= this.across.length * ACROSS.every) note(this.across, ACROSS, x, vx, time)
  }

  /** The rider is back on the road, and not always where they left it. */
  comeBack(time: number): void {
    this.returns.push(Math.ceil(time / ALONG.every))
  }

  finish({ s, x, v, vx }: Rider, time: number): Recording {
    const { along, across, returns } = this
    const seconds = Math.round(time * 100) / 100
    while (along.length < notesIn(seconds, ALONG)) note(along, ALONG, s, v, time)
    while (across.length < notesIn(seconds, ACROSS)) note(across, ACROSS, x, vx, time)
    return { seconds, along, across, returns: returns.filter((back) => back < along.length) }
  }
}

/** Each note is for one exact moment, a little before or after this one. */
function note(notes: number[], { every, step }: Grid, at: number, speed: number, time: number): void {
  // Rounding can give minus zero, which is one zero too many.
  notes.push(Math.round((at + speed * (notes.length * every - time)) / step) || 0)
}

/** Nobody else on the road has this id. */
const GHOST_ID = -1

/** Somebody's ride, played back. It keeps the time of the race it rides along in, so slow motion holds it up too. */
export class Ghost {
  readonly ride: GhostRide
  /** Where they are now. Whoever can draw a rider can draw this one. */
  readonly rider: Rider = createRider(GHOST_ID, 1, 'pipe')
  private time = 0

  constructor(ride: GhostRide) {
    this.ride = ride
  }

  /** True once they are over the line. */
  get finished(): boolean {
    return this.time > this.ride.seconds
  }

  step(track: Track, dt: number): void {
    this.time += dt
    const { rider, time, ride: { along, across, returns } } = this
    const now = time / ALONG.every
    // A wreck cuts the ride in two, and nothing gets smoothed over that.
    const first = returns.findLast((back) => back <= now) ?? 0
    const next = returns.find((back) => back > now) ?? Infinity
    const s = (at: number) => ALONG.step * smooth(along, at / ALONG.every, first, Math.min(next, along.length) - 1)
    const x = (at: number) => ACROSS.step * smooth(across, at / ACROSS.every, first * FINER, Math.min(next * FINER, across.length) - 1)
    rider.s = s(time)
    rider.x = clamp(x(time), -EDGE, EDGE)
    rider.v = (rider.s - s(time - dt)) / dt
    rider.vx = (x(time) - x(time - dt)) / dt
    rider.state = (next - now) * ALONG.every < DOWN_SECONDS ? 'down' : 'ride'
    if (rider.state === 'ride') moveVertically(rider, track, dt)
    else Object.assign(rider, { h: 0, vh: 0, airborne: false })
  }

  /** When they came past this point of the road, in seconds since the start. */
  timeAt(s: number): number {
    const { along, seconds } = this.ride
    const after = along.findIndex((note) => note * ALONG.step > s)
    if (after === 0) return 0
    if (after < 0) return seconds
    return ALONG.every * (after - (along[after] - s / ALONG.step) / (along[after] - along[after - 1]))
  }
}

/** A smooth line through the notes from `first` to `last`. Beyond them it goes straight on. */
function smooth(notes: readonly number[], at: number, first: number, last: number): number {
  if (last <= first) return notes[first]
  const i = clamp(Math.floor(at), first, last - 1)
  const [from, to] = [notes[i], notes[i + 1]]
  const t = at - i
  if (t < 0 || t > 1) return from + (to - from) * t
  const before = i > first ? notes[i - 1] : from * 2 - to
  const after = i + 1 < last ? notes[i + 2] : to * 2 - from
  const leaving = (to - before) / 2
  const arriving = (after - from) / 2
  return from + t * (leaving + t * (3 * (to - from) - 2 * leaving - arriving + t * (2 * (from - to) + leaving + arriving)))
}
