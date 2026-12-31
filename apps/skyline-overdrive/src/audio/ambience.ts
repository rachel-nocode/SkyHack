import { clamp01, lerp } from '../sim/math'
import { glide, type Mixer } from './mixer'
import { noise, type NoiseColor } from './noise'

interface Bed {
  gain: AudioParam
  tone: AudioParam
}

export interface Air {
  speed: number
  /** 0 on the road, 1 off it. */
  airborne: number
  storm: number
  boost: number
  volume: number
}

/** The sounds that never stop: wind, tyres, rain, and the jet when nitro burns. */
export class Ambience {
  private readonly mixer: Mixer
  private readonly wind: Bed
  private readonly buffet: Bed
  private readonly tyres: Bed
  private readonly rain: Bed
  private readonly drops: Bed
  private readonly jet: Bed
  private readonly jetTone: Bed
  private clock = 0

  constructor(mixer: Mixer) {
    this.mixer = mixer
    this.wind = this.bed('pink', 'bandpass', 500, 0.45)
    this.buffet = this.bed('brown', 'lowpass', 150, 0.6)
    this.tyres = this.bed('pink', 'bandpass', 190, 0.9)
    this.rain = this.bed('white', 'bandpass', 5200, 0.35)
    this.drops = this.bed('crackle', 'highpass', 1500, 0.6)
    this.jet = this.bed('pink', 'lowpass', 900, 1.1)
    this.jetTone = this.bed('white', 'bandpass', 1300, 1.6)
  }

  update({ speed, airborne, storm, boost, volume }: Air, dt: number): void {
    this.clock += dt
    const rush = clamp01(speed / 85)
    // Wind never blows evenly. Slow waves of it push against the rider.
    const gust = 0.8 + 0.2 * Math.sin(this.clock * 1.7) * Math.sin(this.clock * 0.61 + 1)
    this.set(this.wind, volume * rush ** 1.7 * 0.62 * gust * (1 + airborne * 0.5), 340 + rush * 900)
    this.set(this.buffet, volume * rush ** 2 * 0.42 * gust, 110 + rush * 90)
    this.set(this.tyres, volume * rush * 0.4 * (1 - airborne), lerp(120, 260, rush))
    this.set(this.rain, volume * storm * 0.13, 4600 + rush * 1500)
    this.set(this.drops, volume * storm * 0.85, 1500)
    this.set(this.jet, volume * boost * 0.85, 700 + boost * 900)
    this.set(this.jetTone, volume * boost * 0.14, 1100 + rush * 500)
  }

  private bed(color: NoiseColor, type: BiquadFilterType, frequency: number, q: number): Bed {
    const { ctx, ambience } = this.mixer
    const source = new AudioBufferSourceNode(ctx, { buffer: noise(color, ctx.sampleRate), loop: true })
    const tone = new BiquadFilterNode(ctx, { type, frequency, Q: q })
    const level = new GainNode(ctx, { gain: 0 })
    source.connect(tone).connect(level).connect(ambience)
    source.start(0, Math.random() * 2)
    return { gain: level.gain, tone: tone.frequency }
  }

  private set({ gain, tone }: Bed, level: number, frequency: number): void {
    glide(gain, level, this.mixer.now, 0.06)
    glide(tone, frequency, this.mixer.now, 0.08)
  }
}
