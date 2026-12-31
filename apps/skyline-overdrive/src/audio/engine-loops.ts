import { clamp } from '../sim/math'
import { Rng } from '../sim/rng'
import { seamless, toBuffer } from './noise'

/**
 * A bike engine is a row of small explosions. How evenly they are spaced is what gives
 * each engine its voice, so the loops are built from the firing order up.
 */
export interface EngineCharacter {
  /** When each cylinder fires, in degrees of the 720 it takes to complete a cycle. */
  firing: readonly number[]
  /** Pitches the exhaust pipe likes to ring at, with how strongly. */
  pipe: ReadonlyArray<readonly [frequency: number, gain: number, q: number]>
  grit: number
}

/** Big four with four different gaps between its bangs. Even gaps add up to one long note, like a vacuum cleaner. */
export const FOUR: EngineCharacter = {
  firing: [0, 190, 430, 660],
  pipe: [[84, 1.1, 1.1], [190, 0.9, 1.2], [420, 0.5, 1.2], [900, 1, 1.3], [1900, 0.65, 1.5], [3600, 0.3, 1.6]],
  grit: 0.7,
}

/** Big twin: slow, heavy, lumpy. */
export const TWIN: EngineCharacter = {
  firing: [0, 270],
  pipe: [[78, 1.2, 1.2], [185, 0.9, 1.5], [420, 0.8, 1.8], [900, 0.7, 2], [1900, 0.4, 2]],
  grit: 0.6,
}

/** Big V8: two uneven rows of four, which is where the burble comes from. */
export const EIGHT: EngineCharacter = {
  firing: [0, 90, 180, 270, 360, 450, 540, 630],
  pipe: [[62, 1.3, 1.1], [138, 1.1, 1.4], [310, 0.7, 1.6], [760, 0.45, 1.8], [1700, 0.24, 1.8]],
  grit: 0.55,
}

/** A truck's six: slow, even, and mostly felt rather than heard. */
export const DIESEL: EngineCharacter = {
  firing: [0, 120, 240, 360, 480, 600],
  pipe: [[48, 1.5, 1.1], [104, 1.2, 1.3], [250, 0.6, 1.5], [1400, 0.35, 1.2], [2900, 0.22, 1.2]],
  grit: 0.9,
}

export interface EngineLoop {
  buffer: AudioBuffer
  /** Engine speed the loop was made at. Playing it faster raises the revs. */
  rpm: number
}

const RATE = 44100
const SEAM = 2048

/** A loop of the engine held at one speed. Whole cycles, so the rhythm never stumbles. */
function bakeLoop(character: EngineCharacter, rpm: number, seed: number): EngineLoop {
  const rng = new Rng(seed)
  const cycleLength = (RATE * 120) / rpm
  const cycles = Math.max(12, Math.round((RATE * 1.4) / cycleLength))
  const length = Math.round(cycles * cycleLength)
  const raw = new Float32Array(length + SEAM)
  // Every cylinder has its own voice, and no two bangs are alike.
  const voices = character.firing.map((degrees) => ({ turn: degrees / 720, power: rng.range(0.66, 1.12), length: rng.range(0.8, 1.3) }))
  const bangs = Array.from({ length: cycles }, () => voices.map(() => ({ late: rng.range(-0.014, 0.014), power: rng.range(0.6, 1.2) })))
  // Short, sharp bangs are what put the rasp in the note.
  const bang = clamp((cycleLength / RATE) * 0.1, 0.0011, 0.0036)
  for (let cycle = -1; cycle * cycleLength < raw.length; cycle += 1) {
    // The same cycle comes back after the loop point, so its bangs have to come back too.
    const own = bangs[(cycle + cycles) % cycles]
    voices.forEach(({ turn, power, length: long }, i) => addBang(raw, (cycle + turn + own[i].late) * cycleLength, bang * long, power * own[i].power, character.grit, rng))
  }
  const sung = sing(raw, character)
  return { rpm, buffer: toBuffer([level(seamless(sung, SEAM), 0.5)], RATE) }
}

/** One cylinder firing: pressure slams up, then sucks back below zero. */
function addBang(out: Float32Array, at: number, seconds: number, power: number, grit: number, rng: Rng): void {
  const span = Math.round(seconds * RATE * 4)
  const from = Math.ceil(at)
  for (let i = Math.max(0, -from); i < span && from + i < out.length; i += 1) {
    const t = (from + i - at) / RATE / seconds
    const push = Math.exp(-t * 2.3) * Math.sin(Math.min(t * 5, Math.PI * 3))
    out[from + i] += power * (push + Math.exp(-t * 3.4) * rng.range(-grit, grit))
  }
}

/** Runs the raw bangs through the exhaust pipe. */
function sing(raw: Float32Array, { pipe }: EngineCharacter): Float32Array {
  const out = raw.map((value) => value * 0.2)
  for (const [frequency, gain, q] of pipe) {
    const w = (2 * Math.PI * frequency) / RATE
    const alpha = Math.sin(w) / (2 * q)
    const a0 = 1 + alpha
    const b0 = alpha / a0
    const a1 = (-2 * Math.cos(w)) / a0
    const a2 = (1 - alpha) / a0
    let [x1, x2, y1, y2] = [0, 0, 0, 0]
    // The first pass warms the filter up, so the loop starts already ringing.
    for (const keep of [false, true]) {
      for (let i = 0; i < raw.length; i += 1) {
        const y = b0 * raw[i] - b0 * x2 - a1 * y1 - a2 * y2
        x2 = x1
        x1 = raw[i]
        y2 = y1
        y1 = y
        if (keep) out[i] += y * gain * 1.6
      }
    }
  }
  return out.map((value) => Math.tanh(value * 1.9))
}

function level(data: Float32Array<ArrayBuffer>, loudness: number): Float32Array<ArrayBuffer> {
  let sum = 0
  for (const value of data) sum += value * value
  const scale = (loudness * 0.5) / Math.sqrt(sum / data.length)
  return data.map((value) => Math.max(-1, Math.min(1, value * scale)))
}

/** What the others on the road have under them. */
export type EngineKind = 'four' | 'twin' | 'eight' | 'diesel'

export interface EngineSet extends Record<EngineKind, EngineLoop> {
  /** Player's engine at rising speeds. The voice blends between them. */
  player: EngineLoop[]
}

export function bakeEngines(): EngineSet {
  return {
    player: [2100, 4500, 7500].map((rpm, i) => bakeLoop(FOUR, rpm, 11 + i)),
    four: bakeLoop(FOUR, 5600, 31),
    twin: bakeLoop(TWIN, 4200, 41),
    eight: bakeLoop(EIGHT, 3600, 51),
    diesel: bakeLoop(DIESEL, 1500, 61),
  }
}
