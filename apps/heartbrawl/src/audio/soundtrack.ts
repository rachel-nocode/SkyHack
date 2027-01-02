import { clamp01, damp } from '../sim/math'
import type { Bank } from './bank'
import type { DrumName } from './drums'
import { glide, type Mixer } from './mixer'
import { SONG, STEPS_PER_BAR, TEMPO, type Section, type SectionId } from './song'
import { ChordVoice, Voice, type VoiceSpec } from './voices'

export const STEP = 60 / TEMPO / 4
export const BAR_SECONDS = STEP * STEPS_PER_BAR
/** Notes are booked this far ahead, so a slow frame never makes the band stumble. */
const AHEAD = 0.2
/** And this far when a long wait is coming. */
const FAR_AHEAD = 3

const BASS: VoiceSpec = {
  oscillators: [
    { type: 'sawtooth', ratio: 1, detune: -7, gain: 0.5 }, { type: 'sawtooth', ratio: 1, detune: 8, gain: 0.5 },
    { type: 'square', ratio: 2, detune: 0, gain: 0.16 }, { type: 'sine', ratio: 1, detune: 0, gain: 0.7 },
  ],
  tone: { low: 190, high: 1500, q: 2.2, close: 0.09 }, attack: 0.002, release: 0.035, drive: 2.2,
}
const GUITAR: VoiceSpec = {
  oscillators: [
    { type: 'sawtooth', ratio: 1, detune: -4, gain: 0.5 }, { type: 'sawtooth', ratio: 1.4983, detune: 5, gain: 0.42 },
    { type: 'sawtooth', ratio: 2, detune: 3, gain: 0.36 },
  ],
  tone: { low: 420, high: 3600, q: 0.8, close: 0.045 }, attack: 0.0015, release: 0.03, drive: 11, cabinet: [105, 4100],
}
const LEAD: VoiceSpec = {
  oscillators: [
    { type: 'sawtooth', ratio: 1, detune: -9, gain: 0.4 }, { type: 'sawtooth', ratio: 1, detune: 10, gain: 0.4 },
    { type: 'square', ratio: 0.5, detune: 0, gain: 0.22 },
  ],
  tone: { low: 1500, high: 5200, q: 0.9, close: 0.32 }, attack: 0.006, release: 0.09, slide: 0.012, vibrato: 9, drive: 1.4,
}
const ARP: VoiceSpec = {
  oscillators: [{ type: 'square', ratio: 1, detune: -5, gain: 0.34 }, { type: 'sawtooth', ratio: 1, detune: 7, gain: 0.4 }],
  tone: { low: 360, high: 3400, q: 1.6, close: 0.07 }, attack: 0.0015, release: 0.05,
}

const LEVEL = { bass: 0.27, guitar: 0.17, lead: 0.2, arp: 0.15, pad: 0.095 } as const
const DRUM_LEVEL: Record<DrumName, number> = {
  kick: 0.62, snare: 0.54, clap: 0.38, hat: 0.4, openHat: 0.42, tom: 0.46, anvil: 0.34, cymbal: 0.6, riser: 0.4, boom: 0.5,
}
const DRUM_PAN: Partial<Record<DrumName, number>> = { hat: 0.22, openHat: 0.26, clap: -0.1, anvil: 0.3, cymbal: -0.25 }
/** Drums that ring out into the open air. */
const ROOMY: ReadonlySet<DrumName> = new Set(['snare', 'clap', 'tom', 'anvil'])
const LOUDNESS: Record<string, number> = { X: 1, x: 0.78, '.': 0.42 }
const FILL = '--------x-x-xxXX'

/** The step nearest to a place in a section, that many `bars` in, and the seconds from there to the step. It can be just behind. */
export function stepAt(bars: number): { bar: number; step: number; wait: number } {
  const steps = bars * STEPS_PER_BAR
  const nearest = Math.round(steps)
  return { bar: Math.floor(nearest / STEPS_PER_BAR), step: nearest % STEPS_PER_BAR, wait: (nearest - steps) * STEP }
}

export interface Mood {
  /** How close the nearest fight is, from 0 to 1. */
  fight: number
  boost: number
}

/**
 * Plays the song in SONG, and changes it to match the race. Guitars and extra drums join in
 * when a rival is alongside, nitro opens the sound up, and each stretch of road is a new part.
 */
export class Soundtrack {
  private readonly mixer: Mixer
  private readonly bank: Bank
  private readonly bass: Voice
  private readonly guitars: readonly Voice[]
  private readonly lead: Voice
  private readonly arp: Voice
  private readonly pad: ChordVoice
  private readonly booked: Array<{ source: AudioBufferSourceNode; at: number }> = []
  private section: Section | null = null
  private current: SectionId | null = null
  private coming: SectionId | null = null
  private filling = false
  private bar = 0
  private step = 0
  private nextAt = 0
  private fight = 0
  private boost = 0
  private lastUpdate = 0

  constructor(mixer: Mixer, bank: Bank) {
    this.mixer = mixer
    this.bank = bank
    const { ctx, music } = mixer
    this.bass = new Voice(ctx, BASS, LEVEL.bass)
    this.guitars = [-0.72, 0.72].map((pan) => new Voice(ctx, detuned(GUITAR, pan * 8), LEVEL.guitar, pan))
    this.lead = new Voice(ctx, LEAD, LEVEL.lead)
    this.arp = new Voice(ctx, ARP, LEVEL.arp, -0.12)
    this.pad = new ChordVoice(ctx, 4, LEVEL.pad)
    const echo = this.buildEcho()
    for (const { out } of [this.bass, ...this.guitars, this.lead, this.arp, this.pad]) out.connect(music)
    this.lead.out.connect(new GainNode(ctx, { gain: 0.36 })).connect(echo)
    this.arp.out.connect(new GainNode(ctx, { gain: 0.75 })).connect(echo)
    const wash = new GainNode(ctx, { gain: 0.3 })
    for (const { out } of [this.lead, this.arp, this.pad]) out.connect(wash)
    wash.connect(mixer.space)
  }

  get playing(): SectionId | null {
    return this.current
  }

  /** Cuts straight to a section, on a downbeat that lands right now. Or to the middle of it, that many `bars` in. */
  cut(id: SectionId, hard = true, bars = 0): void {
    const at = this.mixer.now + 0.012
    for (const voice of [this.bass, ...this.guitars, this.lead, this.arp, this.pad]) voice.hush(at - 0.01)
    for (const { source, at: when } of this.booked.splice(0)) if (when > at) source.stop()
    this.enter(id, at, hard)
    const { bar, step, wait } = stepAt(bars)
    this.bar = bar
    this.step = step
    this.nextAt = at + wait
  }

  /** Changes section a bar from now, with a drum fill leading in. */
  cue(id: SectionId): void {
    if (this.current === id || this.coming === id) return
    this.coming = id
    this.filling = false
  }

  /** Books enough notes to keep playing while the page is too busy to call `update`. */
  holdOn(): void {
    this.book(FAR_AHEAD)
  }

  /** Call every frame. Books the next few notes. */
  update(mood: Mood): void {
    const { now } = this.mixer
    const dt = clamp01(now - this.lastUpdate)
    this.lastUpdate = now
    this.fight = damp(this.fight, mood.fight, mood.fight > this.fight ? 4 : 0.9, dt)
    this.boost = damp(this.boost, mood.boost, 5, dt)
    this.book(AHEAD)
  }

  private book(ahead: number): void {
    const { now } = this.mixer
    if (!this.section) return
    // After a long freeze, skip the missed notes but keep the beat.
    while (this.nextAt < now - STEP * 0.5) this.advance()
    while (this.nextAt < now + ahead) {
      this.playStep(this.section, this.nextAt)
      this.advance()
    }
    while (this.booked.length > 0 && this.booked[0].at < now) this.booked.shift()
  }

  private advance(): void {
    this.nextAt += STEP
    this.step += 1
    if (this.step < STEPS_PER_BAR) return
    this.step = 0
    this.bar += 1
    if (!this.coming) return
    if (this.filling) this.enter(this.coming, this.nextAt, true)
    else {
      this.filling = true
      this.drum('riser', this.nextAt, 1)
    }
  }

  private enter(id: SectionId, at: number, hard: boolean): void {
    this.current = id
    this.section = SONG[id]
    this.coming = null
    this.filling = false
    this.bar = 0
    if (!hard) return
    this.drum('cymbal', at, 1)
    this.drum('boom', at, 0.8)
  }

  private get brawling(): boolean {
    return this.fight > 0.42
  }

  private playStep(section: Section, at: number): void {
    const { step, bar } = this
    const chord = section.chords[bar % section.chords.length]
    if (step === 0) {
      this.pad.play(chord.notes, at, BAR_SECONDS, section.pad, section.open * (1 + this.boost * 0.8))
      this.playLead(section, bar, at)
    }
    this.playDrums(section, step, at)
    this.playBass(section, step, chord.bass, at)
    if (section.heavy || this.brawling) this.playChug(section, step, chord.bass, at)
    this.playArp(section, step, chord.notes, at)
  }

  private playDrums(section: Section, step: number, at: number): void {
    const rows = this.brawling ? { ...section.drums, ...section.fightDrums } : section.drums
    for (const [name, row] of Object.entries(rows) as Array<[DrumName, string]>) {
      const loudness = LOUDNESS[row[step]]
      if (!loudness || (this.filling && step >= 8 && name === 'snare')) continue
      this.drum(name, at, loudness)
      if (name === 'kick') this.pad.pump(at, 0.62 * loudness, STEP * 4)
    }
    const roll = this.filling ? LOUDNESS[FILL[step]] : 0
    if (roll) this.drum('snare', at, roll * (0.55 + step * 0.03))
  }

  private drum(name: DrumName, at: number, loudness: number): void {
    const { mixer, bank } = this
    const source = mixer.play(bank[name], {
      gain: DRUM_LEVEL[name] * loudness, pan: DRUM_PAN[name] ?? 0, delay: Math.max(0, at - mixer.now), out: mixer.music,
      rate: name === 'tom' ? [1.3, 1.12, 0.94, 0.8][this.step % 4] : 1,
      space: ROOMY.has(name) ? 0.16 : 0,
    })
    if (source) this.booked.push({ source, at })
  }

  private playBass(section: Section, step: number, root: number, at: number): void {
    const mark = section.bass[step]
    if (mark === '-' || mark === '=') return
    let steps = 1
    while (section.bass[step + steps] === '=') steps += 1
    const offset = mark === 'o' ? 12 : Number(mark)
    this.bass.bright = (section.open / 2100) * (1 + this.boost * 1.1 + this.fight * 0.25)
    this.bass.play(root + offset, at, steps * STEP * 0.94, step % 4 === 0 ? 1 : 0.86)
  }

  private playChug(section: Section, step: number, root: number, at: number): void {
    const loudness = LOUDNESS[section.chug?.[step] ?? '-']
    if (!loudness) return
    // Fits the chord's root into the low strings of a guitar.
    const low = root < 40 ? root + 12 : root
    this.guitars.forEach((guitar, i) => {
      guitar.bright = 0.75 + this.fight * 0.5
      guitar.play(low, at + i * 0.007, STEP * (loudness > 0.9 ? 1.9 : 0.8), loudness)
    })
  }

  private playArp(section: Section, step: number, notes: readonly number[], at: number): void {
    const mark = section.arp?.[step]
    if (!mark || mark === '-') return
    const { arpOctave = 0, arpLevel = 1, open } = section
    this.arp.bright = Math.min(1.5, open / 2200) * (1 + this.boost * 0.5)
    this.arp.play(notes[Number(mark)] + 12 + arpOctave * 12, at, STEP * 0.85, arpLevel * (step % 4 === 0 ? 0.95 : 0.7))
  }

  private playLead(section: Section, bar: number, at: number): void {
    const { lead, leadFrom = 0 } = section
    if (!lead || bar < leadFrom) return
    const notes = lead[(bar - leadFrom) % lead.length]
    glide(this.lead.out.gain, LEVEL.lead * (this.brawling ? 0.8 : 1), at, 0.1)
    let start = at
    for (const { note, steps } of notes) {
      if (note > 0) this.lead.play(note, start, steps * STEP * 0.96, 1)
      start += steps * STEP
    }
  }

  /** Echoes that bounce from side to side in time with the music. */
  private buildEcho(): AudioNode {
    const { ctx, music } = this.mixer
    const entry = new GainNode(ctx)
    const time = STEP * 3
    const [left, right] = [-0.7, 0.7].map((pan) => {
      const delay = new DelayNode(ctx, { delayTime: time, maxDelayTime: 1 })
      delay.connect(new StereoPannerNode(ctx, { pan })).connect(music)
      return delay
    })
    const dull = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200, Q: 0.5 })
    entry.connect(left)
    left.connect(dull).connect(new GainNode(ctx, { gain: 0.6 })).connect(right)
    right.connect(new GainNode(ctx, { gain: 0.46 })).connect(left)
    return entry
  }
}

/** The same voice, slightly off pitch, so two of them sound like two players. */
function detuned(spec: VoiceSpec, cents: number): VoiceSpec {
  return { ...spec, oscillators: spec.oscillators.map((osc) => ({ ...osc, detune: osc.detune + cents })) }
}
