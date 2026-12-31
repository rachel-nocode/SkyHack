import { clamp01, lerp } from '../sim/math'
import { driveCurve } from './kit'
import { bakeSpace } from './noise'

export interface PlayOptions {
  gain?: number
  /** -1 is hard left, 1 is hard right. */
  pan?: number
  /** Speed and pitch together. */
  rate?: number
  /** Seconds from now. */
  delay?: number
  /** How much of it goes out into the open air and comes back as echo. */
  space?: number
  out?: AudioNode
}

const VOICES = 26

/**
 * The desk. Slow motion muffles everything that is slowed down: weather goes with the world, while engines,
 * impacts and music go with the player. Music has a path of its own, and dips out of the way of big hits.
 */
export class Mixer {
  readonly ctx: BaseAudioContext
  readonly effects: GainNode
  readonly engines: GainNode
  readonly ambience: GainNode
  readonly music: GainNode
  readonly menus: GainNode
  /** Anything sent here echoes. */
  readonly space: GainNode
  /** Engine sound bouncing off the tunnel. */
  readonly tunnel: GainNode
  private readonly worldTone: BiquadFilterNode
  private readonly ownTone: BiquadFilterNode
  private readonly musicTone: BiquadFilterNode
  private readonly musicDuck: GainNode
  private readonly master: GainNode
  private playing = 0

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx
    const gain = (value: number) => new GainNode(ctx, { gain: value })
    this.master = gain(1)
    const press = new DynamicsCompressorNode(ctx, { threshold: -13, knee: 9, ratio: 5, attack: 0.004, release: 0.17 })
    // The compressor turns itself up afterwards, so this brings it back down.
    const trim = gain(0.47)
    // Lifts the top a little, so steel sounds like steel on phone speakers.
    const sparkle = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 3200, gain: 3 })
    const ceiling = new WaveShaperNode(ctx, { curve: driveCurve(1.35), oversample: '2x' })
    this.master.connect(sparkle).connect(press).connect(trim).connect(ceiling).connect(ctx.destination)

    const tone = (q: number) => new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: q })
    this.worldTone = tone(0.6)
    this.worldTone.connect(this.master)
    this.ownTone = tone(0.6)
    this.ownTone.connect(this.master)
    this.effects = gain(0.8)
    this.engines = gain(0.23)
    this.ambience = gain(0.27)
    this.ambience.connect(this.worldTone)
    for (const bus of [this.effects, this.engines]) bus.connect(this.ownTone)

    this.musicTone = tone(0.7)
    this.musicDuck = gain(1)
    this.music = gain(0.43)
    this.music.connect(this.musicTone).connect(this.musicDuck).connect(this.master)

    this.menus = gain(0.8)
    this.menus.connect(this.master)

    this.space = gain(1)
    const air = new ConvolverNode(ctx, { buffer: bakeSpace(ctx.sampleRate, 2.4, 0.42) })
    this.space.connect(air).connect(gain(0.55)).connect(this.ownTone)

    this.tunnel = gain(0)
    const walls = new ConvolverNode(ctx, { buffer: bakeSpace(ctx.sampleRate, 1.1, 0.8) })
    this.engines.connect(this.tunnel).connect(walls).connect(gain(0.9)).connect(this.ownTone)
  }

  get now(): number {
    return this.ctx.currentTime
  }

  /** Plays a finished recording once. */
  play(buffer: AudioBuffer, options: PlayOptions = {}): AudioBufferSourceNode | null {
    const { gain = 1, pan = 0, rate = 1, delay = 0, space = 0, out = this.effects } = options
    if (gain < 0.004 || this.playing >= VOICES) return null
    const { ctx } = this
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate })
    const level = new GainNode(ctx, { gain })
    const place = new StereoPannerNode(ctx, { pan })
    source.connect(level).connect(place).connect(out)
    if (space > 0) level.connect(new GainNode(ctx, { gain: space })).connect(this.space)
    source.start(this.now + delay)
    this.playing += 1
    source.onended = () => {
      this.playing -= 1
      level.disconnect()
    }
    return source
  }

  /** Follows the clocks of the world and of the player: 1 is full speed, close to 0 is a frozen moment. */
  setPace(world: number, own: number): void {
    const highest = (pace: number) => 20000 * 0.03 ** clamp01((1 - pace) * 1.25)
    glide(this.worldTone.frequency, highest(world), this.now, 0.05)
    for (const { frequency } of [this.ownTone, this.musicTone]) glide(frequency, highest(own), this.now, 0.05)
  }

  setTunnel(amount: number): void {
    glide(this.tunnel.gain, amount * 0.9, this.now, 0.12)
  }

  /** Drops the music for a moment, so whatever just happened lands. */
  duck(amount: number, seconds: number): void {
    const { gain } = this.musicDuck
    const { now } = this
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(lerp(1, 0.25, amount), now, 0.012)
    gain.setTargetAtTime(1, now + seconds, 0.16)
  }

  setMuted(muted: boolean): void {
    glide(this.master.gain, muted ? 0 : 1, this.now, 0.03)
  }
}

/** Eases a control towards a value, so nothing ever clicks. */
export function glide(param: AudioParam, value: number, now: number, seconds: number): void {
  param.setTargetAtTime(value, now, seconds)
}
