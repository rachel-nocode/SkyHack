import { clamp, lerp, smoothstep } from './math'

/**
 * The course is a ribbon. Everything in the race lives in ribbon space:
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

export type StretchId = 'golden' | 'atrium' | 'thunderhead' | 'afterdark'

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

export const ROAD_HALF_WIDTH = 8.4
export const LANES = [-5.4, -1.8, 1.8, 5.4] as const
export const TRACK_LENGTH = 4600
export const TRACK_START = -200
export const TRACK_END = TRACK_LENGTH + 700
export const PAD_LENGTH = 9
export const PAD_HALF_WIDTH = 1.5

export const GAP = { from: 2690, to: 2752 } as const
/** The road runs straight through a glass tower here. */
export const TUNNEL = { from: 1430, to: 1570 } as const
export const BRIDGES = [
  { from: 640, to: 900 },
  { from: 3560, to: 3840 },
] as const

export const STRETCHES: readonly Stretch[] = [
  { id: 'golden', name: 'Golden Mile', from: 0 },
  { id: 'atrium', name: 'The Atrium', from: 1300 },
  { id: 'thunderhead', name: 'Thunderhead', from: 1950 },
  { id: 'afterdark', name: 'Afterdark', from: 3050 },
]

const FULL_WIDTH = ROAD_HALF_WIDTH + 1

export const RAMPS: readonly Ramp[] = [
  { from: 760, length: 13, x: 5.4, halfWidth: 1.8, height: 2.1 },
  { from: 1716, length: 13, x: -1.8, halfWidth: 1.8, height: 2.1 },
  { from: 2672, length: 18, x: 0, halfWidth: FULL_WIDTH, height: 3.1 },
  { from: 3480, length: 13, x: 1.8, halfWidth: 1.8, height: 2.1 },
  { from: 4130, length: 13, x: -5.4, halfWidth: 1.8, height: 2.1 },
]

const everyLane = (s: number): Pad[] => LANES.map((x) => ({ s, x }))

export const PADS: readonly Pad[] = [
  { s: 420, x: 1.8 },
  { s: 1010, x: -5.4 },
  { s: 1640, x: 5.4 },
  { s: 2130, x: -1.8 },
  ...everyLane(2606),
  ...everyLane(2650),
  { s: 3330, x: -5.4 },
  { s: 3930, x: 1.8 },
  ...everyLane(4340),
]

interface Bend {
  from: number
  to: number
  /** Positive bends right. */
  radius: number
}

const BENDS: readonly Bend[] = [
  { from: 260, to: 640, radius: 520 },
  { from: 900, to: 1300, radius: -380 },
  { from: 1330, to: 1420, radius: 420 },
  { from: 1590, to: 1700, radius: 460 },
  { from: 1980, to: 2350, radius: 450 },
  { from: 2400, to: 2600, radius: -500 },
  { from: 2860, to: 3300, radius: -420 },
  { from: 3400, to: 3560, radius: 480 },
  { from: 3850, to: 4250, radius: 360 },
]

/** Distance and height pairs. The dive at 2 km drops the road into the storm cloud. */
const ELEVATION: ReadonlyArray<readonly [number, number]> = [
  [TRACK_START, 0], [0, 0], [300, 2], [650, 16], [900, 14], [1300, -2], [1500, 2], [1700, 6],
  [1950, 10], [2200, -18], [2450, -46], [2700, -52], [2800, -52], [3000, -38], [3200, -8],
  [3400, 14], [3700, 22], [3900, 20], [4300, 6], [4600, 4], [TRACK_END, 4],
]

const STEP = 2
const SAMPLES = Math.ceil((TRACK_END - TRACK_START) / STEP) + 1
const BANK_GAIN = 46
const MAX_BANK = 0.17

function bendAt(s: number): number {
  const bend = BENDS.find((entry) => s >= entry.from && s < entry.to)
  return bend ? 1 / bend.radius : 0
}

function elevationAt(s: number): number {
  for (let i = 1; i < ELEVATION.length; i += 1) {
    const [toS, toY] = ELEVATION[i]
    if (s > toS) continue
    const [fromS, fromY] = ELEVATION[i - 1]
    return lerp(fromY, toY, smoothstep(fromS, toS, s))
  }
  return ELEVATION[ELEVATION.length - 1][1]
}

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

const profile = (fn: (s: number) => number) =>
  Float64Array.from({ length: SAMPLES }, (_, i) => fn(TRACK_START + i * STEP))

const curvature = relax(profile(bendAt), 14, 3)
const elevation = relax(profile(elevationAt), 16, 3)

/** Twelve numbers a sample: position, forward, right, up. */
const STRIDE = 12
const frames = buildFrames()

function buildFrames(): Float64Array {
  const data = new Float64Array(SAMPLES * STRIDE)
  let heading = 0
  let x = 0
  let z = 0
  for (let i = 0; i < SAMPLES; i += 1) {
    const rise = (elevation[Math.min(i + 1, SAMPLES - 1)] - elevation[Math.max(i - 1, 0)]) / (2 * STEP)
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

function sampleIndex(s: number): { index: number; t: number } {
  const position = clamp((s - TRACK_START) / STEP, 0, SAMPLES - 1.001)
  const index = Math.floor(position)
  return { index, t: position - index }
}

export function curvatureAt(s: number): number {
  const { index, t } = sampleIndex(s)
  return lerp(curvature[index], curvature[index + 1], t)
}

export function createFrame(): TrackFrame {
  const zero = () => ({ x: 0, y: 0, z: 0 })
  return { position: zero(), forward: zero(), right: zero(), up: zero() }
}

/** Fills `out` with the world position and axes of the road centre at `s`. */
export function frameAt(s: number, out: TrackFrame): TrackFrame {
  const { index, t } = sampleIndex(s)
  const a = index * STRIDE
  const b = a + STRIDE
  const read = (target: Vec3, offset: number) => {
    target.x = lerp(frames[a + offset], frames[b + offset], t)
    target.y = lerp(frames[a + offset + 1], frames[b + offset + 1], t)
    target.z = lerp(frames[a + offset + 2], frames[b + offset + 2], t)
  }
  read(out.position, 0)
  read(out.forward, 3)
  read(out.right, 6)
  read(out.up, 9)
  return out
}

export function stretchAt(s: number): Stretch {
  let current = STRETCHES[0]
  for (const stretch of STRETCHES) if (s >= stretch.from) current = stretch
  return current
}

export function overGap(s: number): boolean {
  return s > GAP.from && s < GAP.to
}

export function rampAt(s: number, x: number): Ramp | undefined {
  return RAMPS.find(
    (ramp) => s >= ramp.from && s <= ramp.from + ramp.length && Math.abs(x - ramp.x) <= ramp.halfWidth,
  )
}

export function onPad(s: number, x: number): boolean {
  return PADS.some((pad) => s >= pad.s && s <= pad.s + PAD_LENGTH && Math.abs(x - pad.x) <= PAD_HALF_WIDTH)
}
