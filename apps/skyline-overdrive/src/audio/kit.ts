import { bakeSpace, noise, type NoiseColor } from './noise'
import { Rng } from '../sim/rng'

/** How loud a sound is over time: up to `gain`, held, then dying away. Seconds. */
interface Shape {
  at?: number
  attack?: number
  hold?: number
  decay: number
  gain: number
}

interface Sweep {
  type: BiquadFilterType
  from: number
  /** Where the filter ends up. Leave out to stay put. */
  to?: number
  /** A point to pass through half way, for sounds that rise and fall. */
  via?: number
  q?: number
}

export interface ToneSpec extends Shape {
  type?: OscillatorType
  from: number
  to?: number
  /** Seconds the pitch takes to get there. Defaults to the whole decay. */
  glide?: number
  detune?: number
  filter?: Sweep
}

export interface NoiseSpec extends Shape {
  color?: NoiseColor
  filter?: Sweep
  rate?: number
}

export interface ModesSpec {
  at?: number
  /** Lowest ringing frequency. */
  base: number
  ratios: readonly number[]
  /** Seconds the lowest one rings. Higher ones die sooner. */
  ring: number
  gain: number
}

/** How a big sheet of metal rings when it is struck. */
export const SHEET = [1, 1.52, 2.24, 2.89, 3.76, 4.81] as const

const SILENT = 0.0001

/** Building blocks for making sounds from nothing: tones, noise and struck metal. */
export class Kit {
  readonly ctx: BaseAudioContext
  readonly out: AudioNode
  readonly rng: Rng

  constructor(ctx: BaseAudioContext, out: AudioNode, seed: number) {
    this.ctx = ctx
    this.out = out
    this.rng = new Rng(seed)
  }

  /** The same kit, but everything it makes goes through these nodes first. */
  through(...chain: AudioNode[]): Kit {
    chain.reduce((from, to) => from.connect(to)).connect(this.out)
    return this.into(chain[0])
  }

  /** The same kit out on the road, where everything it makes also comes back off walls and rails. */
  room(seconds: number, amount: number): Kit {
    const inside = this.gain(1)
    const walls = new ConvolverNode(this.ctx, { buffer: bakeSpace(this.ctx.sampleRate, seconds, 0.4, 1) })
    inside.connect(this.out)
    inside.connect(walls).connect(this.gain(amount)).connect(this.out)
    return this.into(inside)
  }

  filter(type: BiquadFilterType, frequency: number, q = 0.7, gain = 0): BiquadFilterNode {
    return new BiquadFilterNode(this.ctx, { type, frequency, Q: q, gain })
  }

  /** Warm at low amounts, crunchy at high ones. */
  drive(amount: number): WaveShaperNode {
    return new WaveShaperNode(this.ctx, { curve: driveCurve(amount), oversample: '2x' })
  }

  gain(value: number): GainNode {
    return new GainNode(this.ctx, { gain: value })
  }

  pan(value: number): StereoPannerNode {
    return new StereoPannerNode(this.ctx, { pan: value })
  }

  tone(spec: ToneSpec): void {
    const { type = 'sine', from, to = from, decay, glide = decay, detune = 0, filter } = spec
    const { start, end, level } = this.shape(spec, filter)
    const osc = new OscillatorNode(this.ctx, { type, frequency: from, detune })
    osc.frequency.setValueAtTime(from, start)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + glide)
    osc.connect(level)
    osc.start(start)
    osc.stop(end)
  }

  noise(spec: NoiseSpec): void {
    const { color = 'white', filter, rate = 1 } = spec
    const { start, end, level } = this.shape(spec, filter)
    const source = new AudioBufferSourceNode(this.ctx, { buffer: noise(color, this.ctx.sampleRate), loop: true, playbackRate: rate })
    source.connect(level)
    source.start(start, this.rng.range(0, 2.5))
    source.stop(end)
  }

  /** Something hard being struck: several pitches that all ring and fade at their own speed. */
  modes({ at = 0, base, ratios, ring, gain }: ModesSpec): void {
    ratios.forEach((ratio, i) => {
      const from = base * ratio * this.rng.range(0.985, 1.015)
      if (from > this.ctx.sampleRate * 0.42) return
      this.tone({ at, from, attack: 0.001, decay: ring / (1 + i * 0.7), gain: (gain * this.rng.range(0.7, 1)) / (1 + i * 0.55) })
    })
  }

  private into(out: AudioNode): Kit {
    const inner = new Kit(this.ctx, out, 1)
    Object.assign(inner, { rng: this.rng })
    return inner
  }

  private shape({ at = 0, attack = 0.002, hold = 0, decay, gain }: Shape, sweep?: Sweep) {
    const level = this.gain(0)
    const peak = at + attack
    const fade = peak + hold
    const end = fade + decay
    level.gain.setValueAtTime(0, at)
    level.gain.linearRampToValueAtTime(gain, peak)
    level.gain.setValueAtTime(gain, fade)
    level.gain.exponentialRampToValueAtTime(Math.max(SILENT, gain * 0.002), end)
    level.gain.linearRampToValueAtTime(0, end + 0.006)
    if (!sweep) level.connect(this.out)
    else level.connect(this.sweep(sweep, at, end)).connect(this.out)
    return { start: at, end: end + 0.01, level }
  }

  private sweep({ type, from, to, via, q = 0.7 }: Sweep, at: number, end: number): BiquadFilterNode {
    const node = this.filter(type, from, q)
    node.frequency.setValueAtTime(from, at)
    if (via) node.frequency.exponentialRampToValueAtTime(via, (at + end) / 2)
    if (to) node.frequency.exponentialRampToValueAtTime(to, end)
    return node
  }
}

const curves = new Map<number, Float32Array<ArrayBuffer>>()

/** A soft limit: quiet parts pass, loud parts squash. Output stays between -1 and 1. */
export function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  let curve = curves.get(amount)
  if (!curve) {
    const size = 2049
    curve = new Float32Array(size)
    const full = Math.tanh(amount)
    for (let i = 0; i < size; i += 1) curve[i] = Math.tanh(amount * ((i / (size - 1)) * 2 - 1)) / full
    curves.set(amount, curve)
  }
  return curve
}

/** Turns a note number into a pitch. 69 is the A that orchestras tune to. */
export function pitch(note: number): number {
  return 440 * 2 ** ((note - 69) / 12)
}
