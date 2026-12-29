import { driveCurve, pitch } from './kit'

interface OscillatorSpec {
  type: OscillatorType
  /** Compared with the note being played: 1 is the note, 2 an octave up, 0.5 an octave down. */
  ratio: number
  detune: number
  gain: number
}

export interface VoiceSpec {
  oscillators: readonly OscillatorSpec[]
  /** The filter snaps open to `high` on each note, then closes to `low`. */
  tone: { low: number; high: number; q: number; close: number }
  attack: number
  release: number
  /** Overdrive, for guitars and angry basses. */
  drive?: number
  /** Trims the harsh top and muddy bottom, like a guitar speaker does. */
  cabinet?: readonly [low: number, high: number]
  /** Seconds to slide between notes. */
  slide?: number
  /** Slow wobble in pitch, in cents. */
  vibrato?: number
}

/**
 * One synth line playing one note at a time. Its oscillators never stop, only the volume
 * opens and closes, which costs far less than building new ones for every note.
 */
export class Voice {
  readonly out: GainNode
  /** 1 is normal. Higher lets more edge through. */
  bright = 1
  private readonly spec: VoiceSpec
  private readonly oscillators: Array<{ node: OscillatorNode; ratio: number }>
  private readonly filters: BiquadFilterNode[]
  private readonly gate: GainNode

  constructor(ctx: BaseAudioContext, spec: VoiceSpec, level: number, pan = 0) {
    this.spec = spec
    const { tone, drive, cabinet, vibrato = 0 } = spec
    this.gate = new GainNode(ctx, { gain: 0 })
    this.filters = [0, 1].map(() => new BiquadFilterNode(ctx, { type: 'lowpass', frequency: tone.low, Q: tone.q }))
    this.oscillators = spec.oscillators.map(({ type, ratio, detune, gain }) => {
      const node = new OscillatorNode(ctx, { type, detune, frequency: 110 * ratio })
      node.connect(new GainNode(ctx, { gain })).connect(this.filters[0])
      node.start()
      return { node, ratio }
    })
    if (vibrato > 0) {
      const wobble = new OscillatorNode(ctx, { frequency: 5.4 })
      const depth = new GainNode(ctx, { gain: vibrato })
      wobble.connect(depth)
      for (const { node } of this.oscillators) depth.connect(node.detune)
      wobble.start()
    }
    this.out = new GainNode(ctx, { gain: level })
    let last: AudioNode = this.filters[0].connect(this.filters[1]).connect(this.gate)
    if (drive) last = last.connect(new WaveShaperNode(ctx, { curve: driveCurve(drive), oversample: '2x' }))
    if (cabinet) {
      last = last
        .connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: cabinet[0], Q: 0.7 }))
        .connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1900, Q: 0.9, gain: 5 }))
        .connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cabinet[1], Q: 0.9 }))
        .connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cabinet[1] * 1.15, Q: 0.6 }))
    }
    last.connect(new StereoPannerNode(ctx, { pan })).connect(this.out)
  }

  play(note: number, at: number, seconds: number, loudness = 1): void {
    const { tone, attack, release, slide = 0 } = this.spec
    const frequency = pitch(note)
    for (const { node, ratio } of this.oscillators) {
      if (slide > 0) node.frequency.setTargetAtTime(frequency * ratio, at, slide)
      else node.frequency.setValueAtTime(frequency * ratio, at)
    }
    for (const filter of this.filters) {
      filter.frequency.setTargetAtTime(Math.min(16000, tone.high * this.bright * (0.5 + loudness * 0.5)), at, 0.003)
      filter.frequency.setTargetAtTime(tone.low * this.bright, at + 0.012, tone.close)
    }
    const { gain } = this.gate
    gain.setTargetAtTime(loudness, at, attack)
    gain.setTargetAtTime(0, at + Math.max(attack * 2, seconds - release), release / 2.5)
  }

  /** Forgets everything planned after this moment. */
  hush(at: number): void {
    const params = [this.gate.gain, ...this.filters.map((filter) => filter.frequency), ...this.oscillators.map(({ node }) => node.frequency)]
    for (const param of params) param.cancelScheduledValues(at)
    this.gate.gain.setTargetAtTime(0, at, 0.012)
  }
}

/** Several detuned saws per note, spread left to right. The wide bed under everything. */
export class ChordVoice {
  readonly out: GainNode
  private readonly notes: Array<{ nodes: OscillatorNode[] }>
  private readonly gate: GainNode
  private readonly pumpGate: GainNode
  private readonly filter: BiquadFilterNode

  constructor(ctx: BaseAudioContext, size: number, level: number) {
    this.out = new GainNode(ctx, { gain: level })
    this.gate = new GainNode(ctx, { gain: 0 })
    this.pumpGate = new GainNode(ctx, { gain: 1 })
    this.filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 900, Q: 0.6 })
    this.filter.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 170, Q: 0.6 })).connect(this.gate).connect(this.pumpGate).connect(this.out)
    this.notes = Array.from({ length: size }, (_, i) => ({
      nodes: [-1, 1].map((side) => {
        const node = new OscillatorNode(ctx, { type: 'sawtooth', detune: side * (7 + i * 1.6) })
        node.connect(new StereoPannerNode(ctx, { pan: side * (0.35 + 0.14 * i) })).connect(this.filter)
        node.start()
        return node
      }),
    }))
  }

  play(chord: readonly number[], at: number, seconds: number, loudness: number, open: number): void {
    this.notes.forEach(({ nodes }, i) => {
      const frequency = pitch(chord[i % chord.length] + (i >= chord.length ? 12 : 0))
      for (const node of nodes) node.frequency.setTargetAtTime(frequency, at, 0.008)
    })
    this.gate.gain.setTargetAtTime(loudness * 0.55, at, 0.012)
    this.gate.gain.setTargetAtTime(loudness, at + 0.05, seconds * 0.35)
    this.filter.frequency.setTargetAtTime(open, at, seconds * 0.4)
  }

  /** Ducks under the kick drum, which is what makes dance music breathe. */
  pump(at: number, depth: number, beat: number): void {
    const { gain } = this.pumpGate
    gain.setTargetAtTime(1 - depth, at, 0.006)
    gain.setTargetAtTime(1, at + 0.05, beat * 0.32)
  }

  hush(at: number): void {
    for (const { gain } of [this.gate, this.pumpGate]) gain.cancelScheduledValues(at)
    this.gate.gain.setTargetAtTime(0, at, 0.08)
    this.pumpGate.gain.setTargetAtTime(1, at, 0.05)
  }
}
