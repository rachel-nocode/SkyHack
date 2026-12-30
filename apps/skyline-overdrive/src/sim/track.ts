import type { PickupKind } from './events'
import { clamp, lerp, smoothstep } from './math'

/**
 * The road is a ribbon. Everything in the race lives in ribbon space:
 *   s = metres along the road, x = metres right of the centre line, h = metres above the deck.
 * Only this file knows how the ribbon bends through the world.
 */

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface TrackFrame {
  position: Vec3
  forward: Vec3
  right: Vec3
  up: Vec3
}

/** A piece of road, in metres from the start line. */
export interface Span {
  from: number
  to: number
}

/** How much of `s` is on one of these pieces of road, from 0 to 1, with `fade` metres of change on both sides of each end. */
export function presence(spans: readonly Span[], s: number, fade: number): number {
  const edge = fade + 0.005
  return spans.reduce((most, { from, to }) => Math.max(most, smoothstep(from - edge, from + edge, s) * smoothstep(to + edge, to - edge, s)), 0)
}

export type StretchId = 'golden' | 'atrium' | 'thunderhead' | 'afterdark' | 'rustworks' | 'foundry' | 'neon' | 'dawn'

export interface Stretch {
  id: StretchId
  name: string
  from: number
}

export interface Ramp {
  from: number
  length: number
  x: number
  halfWidth: number
  height: number
}

export interface Pad {
  s: number
  x: number
}

export interface Bend extends Span {
  /** Positive bends right. */
  radius: number
}

/** One road, written down: its shape, and everything on it that matters to the race. */
export interface Course {
  /** Metres from the start line to the finish. */
  length: number
  /** Where the tarmac ends, if it leads into a building with a floor of its own. */
  paved?: number
  stretches: readonly Stretch[]
  bends: readonly Bend[]
  /** Distance and height pairs. */
  elevation: ReadonlyArray<readonly [number, number]>
  /** Where the road is broken, and has to be jumped. */
  gaps: readonly Span[]
  /** Where it runs through a building. */
  halls: readonly Span[]
  bridges: readonly Span[]
  ramps: readonly Ramp[]
  pads: readonly Pad[]
  pickups: ReadonlyArray<readonly [PickupKind, s: number, x: number]>
}

export const ROAD_HALF_WIDTH = 8.4
export const LANES = [-5.4, -1.8, 1.8, 5.4] as const
export const PAD_LENGTH = 9
export const PAD_HALF_WIDTH = 1.5

/** The road starts before the start line and carries on past the finish. */
export const TRACK_START = -200
const RUN_OUT = 700

const STEP = 2
const BANK_GAIN = 46
const MAX_BANK = 0.17
/** Twelve numbers a sample: position, forward, right, up. */
const STRIDE = 12

/** Rounds off corners in a profile so the camera and the bikes never feel a kink. */
function relax(values: Float64Array, radius: number, passes: number): Float64Array {
  let current = values
  for (let pass = 0; pass < passes; pass += 1) {
    const next = new Float64Array(current.length)
    let sum = 0
    const at = (i: number) => current[clamp(i, 0, current.length - 1)]
    for (let i = -radius; i <= radius; i += 1) sum += at(i)
    for (let i = 0; i < current.length; i += 1) {
      next[i] = sum / (radius * 2 + 1)
      sum += at(i + radius + 1) - at(i - radius)
    }
    current = next
  }
  return current
}

function bendAt(bends: Course['bends'], s: number): number {
  const bend = bends.find((entry) => s >= entry.from && s < entry.to)
  return bend ? 1 / bend.radius : 0
}

function elevationAt(points: Course['elevation'], s: number): number {
  if (s <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i += 1) {
    const [toS, toY] = points[i]
    if (s > toS) continue
    const [fromS, fromY] = points[i - 1]
    return lerp(fromY, toY, smoothstep(fromS, toS, s))
  }
  return points[points.length - 1][1]
}

export function createFrame(): TrackFrame {
  const zero = () => ({ x: 0, y: 0, z: 0 })
  return { position: zero(), forward: zero(), right: zero(), up: zero() }
}

/** A course laid out through the world, ready to be ridden and drawn. */
export class Track {
  readonly course: Course
  readonly start = TRACK_START
  readonly end: number
  /** Where the tarmac, the barriers and the lamps stop. */
  readonly paved: number
  private readonly samples: number
  private readonly curvature: Float64Array
  private readonly frames: Float64Array

  constructor(course: Course) {
    this.course = course
    this.end = course.length + RUN_OUT
    this.paved = course.paved ?? this.end
    this.samples = Math.ceil((this.end - TRACK_START) / STEP) + 1
    this.curvature = relax(this.profile((s) => bendAt(course.bends, s)), 14, 3)
    this.frames = this.buildFrames(relax(this.profile((s) => elevationAt(course.elevation, s)), 16, 3))
  }

  private profile(fn: (s: number) => number): Float64Array {
    return Float64Array.from({ length: this.samples }, (_, i) => fn(TRACK_START + i * STEP))
  }

  private buildFrames(elevation: Float64Array): Float64Array {
    const { curvature, samples } = this
    const data = new Float64Array(samples * STRIDE)
    let heading = 0
    let x = 0
    let z = 0
    for (let i = 0; i < samples; i += 1) {
      const rise = (elevation[Math.min(i + 1, samples - 1)] - elevation[Math.max(i - 1, 0)]) / (2 * STEP)
      const pitch = Math.atan(rise)
      const bank = clamp(curvature[i] * BANK_GAIN, -MAX_BANK, MAX_BANK)
      const fx = Math.sin(heading) * Math.cos(pitch)
      const fy = Math.sin(pitch)
      const fz = -Math.cos(heading) * Math.cos(pitch)
      const rx = Math.cos(heading)
      const rz = Math.sin(heading)
      // up = right x forward
      const ux = -rz * fy
      const uy = rz * fx - rx * fz
      const uz = rx * fy
      const c = Math.cos(bank)
      const k = Math.sin(bank)
      data.set([
        x, elevation[i], z,
        fx, fy, fz,
        rx * c - ux * k, -uy * k, rz * c - uz * k,
        ux * c + rx * k, uy * c, uz * c + rz * k,
      ], i * STRIDE)
      heading += curvature[i] * STEP
      x += Math.sin(heading) * STEP
      z -= Math.cos(heading) * STEP
    }
    return data
  }

  curvatureAt(s: number): number {
    const position = this.sampleAt(s)
    const index = Math.floor(position)
    return lerp(this.curvature[index], this.curvature[index + 1], position - index)
  }

  /** Fills `out` with the world position and axes of the road centre at `s`. */
  frameAt(s: number, out: TrackFrame): TrackFrame {
    const position = this.sampleAt(s)
    const index = Math.floor(position)
    const t = position - index
    this.read(out.position, index * STRIDE, t)
    this.read(out.forward, index * STRIDE + 3, t)
    this.read(out.right, index * STRIDE + 6, t)
    this.read(out.up, index * STRIDE + 9, t)
    return out
  }

  private sampleAt(s: number): number {
    return clamp((s - TRACK_START) / STEP, 0, this.samples - 1.001)
  }

  private read(target: Vec3, a: number, t: number): void {
    const { frames } = this
    const b = a + STRIDE
    target.x = lerp(frames[a], frames[b], t)
    target.y = lerp(frames[a + 1], frames[b + 1], t)
    target.z = lerp(frames[a + 2], frames[b + 2], t)
  }

  stretchAt(s: number): Stretch {
    const { stretches } = this.course
    let current = stretches[0]
    for (const stretch of stretches) if (s >= stretch.from) current = stretch
    return current
  }

  overGap(s: number): boolean {
    return this.course.gaps.some(({ from, to }) => s > from && s < to)
  }

  rampAt(s: number, x: number): Ramp | undefined {
    return this.course.ramps.find(
      (ramp) => s >= ramp.from && s <= ramp.from + ramp.length && Math.abs(x - ramp.x) <= ramp.halfWidth,
    )
  }

  onPad(s: number, x: number): boolean {
    return this.course.pads.some((pad) => s >= pad.s && s <= pad.s + PAD_LENGTH && Math.abs(x - pad.x) <= PAD_HALF_WIDTH)
  }
}
