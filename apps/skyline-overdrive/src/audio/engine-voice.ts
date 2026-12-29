import { clamp, clamp01, damp } from '../sim/math'
import type { EngineKind, EngineLoop, EngineSet } from './engine-loops'
import { glide, type Mixer } from './mixer'

/** Metres a second where each gear runs out of revs. */
const GEARS = [22, 36, 52, 68, 85, 106] as const
const REDLINE = 11600
const IDLE = 1900

/** Revs standing still, how many more for every metre a second, and how much louder than a bike. */
const OTHERS: Record<EngineKind, { idle: number; climb: number; loud: number }> = {
  four: { idle: 5200, climb: 52, loud: 1 },
  twin: { idle: 3100, climb: 24, loud: 1 },
  eight: { idle: 2100, climb: 36, loud: 1.5 },
  diesel: { idle: 1050, climb: 11, loud: 1.7 },
}

/** Works out what the engine would be doing at a given speed, gear changes included. */
export class Gearbox {
  rpm = IDLE
  /** How hard the throttle is open, from 0 to 1. */
  load = 0
  private gear = 0
  private clutch = 0

  /** `push` is what the rider wants, from 0 (coasting) to 1 (flat out). */
  update(speed: number, push: number, dt: number): void {
    const last = GEARS.length - 1
    if (this.gear < last && speed > GEARS[this.gear] * 0.95) this.shift(1)
    else if (this.gear > 0 && speed < GEARS[this.gear - 1] * 0.74) this.shift(-1)
    this.clutch = Math.max(0, this.clutch - dt)
    const wanted = Math.max(IDLE, (REDLINE * speed) / GEARS[this.gear])
    this.rpm = damp(this.rpm, wanted, 17, dt)
    this.load = damp(this.load, this.clutch > 0 ? 0.1 : push, this.clutch > 0 ? 40 : 9, dt)
  }

  /** Twists the throttle in neutral, for showing off on the start line. */
  rev(amount: number, dt: number): void {
    this.rpm = damp(this.rpm, IDLE + amount * 6400, amount > 0.2 ? 9 : 3.6, dt)
    this.load = damp(this.load, amount, 10, dt)
  }

  reset(): void {
    this.gear = 0
    this.rpm = IDLE
    this.load = 0
  }

  private shift(by: 1 | -1): void {
    this.gear += by
    this.clutch = 0.075
  }
}

interface Layer {
  source: AudioBufferSourceNode
  gain: GainNode
  rpm: number
}

function startLayer(mixer: Mixer, { buffer, rpm }: EngineLoop, out: AudioNode): Layer {
  const source = new AudioBufferSourceNode(mixer.ctx, { buffer, loop: true })
  const gain = new GainNode(mixer.ctx, { gain: 0 })
  source.connect(gain).connect(out)
  source.start(0, (rpm % 97) / 100)
  return { source, gain, rpm }
}

/** The player's engine: recordings made at three speeds, blended so it never sounds stretched. */
export class PlayerEngine {
  private readonly mixer: Mixer
  private readonly layers: Layer[]
  private readonly tone: BiquadFilterNode
  private readonly level: GainNode

  constructor(mixer: Mixer, { player }: EngineSet) {
    this.mixer = mixer
    const { ctx } = mixer
    this.tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 900, Q: 0.8 })
    this.level = new GainNode(ctx, { gain: 0 })
    this.tone.connect(this.level).connect(mixer.engines)
    this.layers = player.map((loop) => startLayer(mixer, loop, this.tone))
  }

  update({ rpm, load }: Gearbox, volume: number, pace: number): void {
    const { now } = this.mixer
    const { layers } = this
    const slowed = 0.45 + 0.55 * pace
    layers.forEach(({ source, gain, rpm: made }, i) => {
      const below = layers[i - 1]?.rpm ?? 0
      const above = layers[i + 1]?.rpm ?? Infinity
      const rising = below ? clamp01(Math.log(rpm / below) / Math.log(made / below)) : 1
      const falling = above < Infinity ? clamp01(Math.log(above / rpm) / Math.log(above / made)) : 1
      glide(gain.gain, Math.sin((Math.min(rising, falling) * Math.PI) / 2), now, 0.02)
      glide(source.playbackRate, (rpm / made) * slowed, now, 0.018)
    })
    glide(this.tone.frequency, 520 + load * 5200 + (rpm / REDLINE) * 1900, now, 0.03)
    glide(this.level.gain, volume * (0.42 + load * 0.58), now, 0.04)
  }
}

/** Someone else's engine, heard from the player's seat. */
export class RivalEngine {
  /** Whose engine this is right now. */
  owner = -1
  private readonly mixer: Mixer
  private readonly layers: ReadonlyArray<readonly [EngineKind, Layer]>
  private readonly tone: BiquadFilterNode
  private readonly place: StereoPannerNode

  constructor(mixer: Mixer, engines: EngineSet) {
    this.mixer = mixer
    this.tone = new BiquadFilterNode(mixer.ctx, { type: 'lowpass', frequency: 1500, Q: 0.7 })
    this.place = new StereoPannerNode(mixer.ctx)
    this.tone.connect(this.place).connect(mixer.engines)
    const kinds = Object.keys(OTHERS) as EngineKind[]
    this.layers = kinds.map((kind) => [kind, startLayer(mixer, engines[kind], this.tone)] as const)
  }

  /** `closing` is how fast the gap is shrinking, which bends the pitch. */
  update(kind: EngineKind, speed: number, closing: number, dx: number, distance: number, volume: number, pace: number): void {
    const { now } = this.mixer
    const near = 1 / (1 + (distance / 6.5) ** 2)
    const { idle, climb, loud } = OTHERS[kind]
    const rpm = idle + speed * climb
    const bend = 1 + clamp(closing / 343, -0.12, 0.12)
    for (const [name, layer] of this.layers) {
      glide(layer.gain.gain, name === kind ? volume * near * loud : 0, now, 0.06)
      glide(layer.source.playbackRate, (rpm / layer.rpm) * bend * (0.45 + 0.55 * pace), now, 0.04)
    }
    glide(this.tone.frequency, 600 + near * 4600, now, 0.06)
    glide(this.place.pan, clamp(dx / 5, -0.85, 0.85), now, 0.05)
  }

  silence(): void {
    for (const [, { gain }] of this.layers) glide(gain.gain, 0, this.mixer.now, 0.05)
  }
}
