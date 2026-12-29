import type { Recipe } from './effects'
import { BAR, SHEET } from './kit'

/** The drum kit. Big room, hard hits, short tails, so it cuts through engines and wind. */
const KIT = {
  kick: {
    seconds: 0.5, peak: 0.95,
    build(kit) {
      const body = kit.through(kit.drive(2.6))
      body.tone({ from: 172, to: 46, glide: 0.09, attack: 0.001, hold: 0.03, decay: 0.3, gain: 1 })
      kit.noise({ attack: 0.0006, decay: 0.012, gain: 0.7, filter: { type: 'bandpass', from: 3400, q: 0.7 } })
      kit.tone({ from: 820, to: 180, glide: 0.02, attack: 0.0006, decay: 0.03, gain: 0.5 })
    },
  },
  /** Cracks, blooms, then shuts off dead. */
  snare: {
    seconds: 0.5, peak: 0.86,
    build(kit) {
      const body = kit.through(kit.drive(2))
      body.tone({ from: 262, to: 178, glide: 0.05, attack: 0.001, decay: 0.15, gain: 0.8 })
      body.noise({ attack: 0.001, decay: 0.13, gain: 0.8, filter: { type: 'highpass', from: 1300 } })
      kit.noise({ color: 'pink', attack: 0.012, hold: 0.17, decay: 0.07, gain: 0.5, filter: { type: 'bandpass', from: 1700, q: 0.5 } })
      kit.noise({ attack: 0.0006, decay: 0.012, gain: 0.8, filter: { type: 'highpass', from: 4200 } })
    },
  },
  clap: {
    seconds: 0.36, peak: 0.6,
    build(kit) {
      for (const at of [0, 0.011, 0.021]) kit.noise({ at, attack: 0.0008, decay: 0.012, gain: 0.8, filter: { type: 'bandpass', from: 1500, q: 1.1 } })
      kit.noise({ at: 0.031, attack: 0.001, decay: 0.19, gain: 0.8, filter: { type: 'bandpass', from: 1650, q: 0.9 } })
    },
  },
  hat: { seconds: 0.08, peak: 0.5, build: (kit) => kit.noise({ attack: 0.0006, decay: 0.045, gain: 1, filter: { type: 'highpass', from: 7800 } }) },
  openHat: {
    seconds: 0.34, peak: 0.46,
    build(kit) {
      kit.noise({ attack: 0.001, decay: 0.24, gain: 0.8, filter: { type: 'highpass', from: 7000 } })
      for (const from of [5230, 6410, 7890]) kit.tone({ type: 'square', from, attack: 0.001, decay: 0.16, gain: 0.07 })
    },
  },
  tom: {
    seconds: 0.62, peak: 0.86,
    build(kit) {
      const body = kit.through(kit.drive(2))
      body.tone({ from: 178, to: 84, glide: 0.16, attack: 0.001, decay: 0.42, gain: 1 })
      body.noise({ decay: 0.05, gain: 0.35, filter: { type: 'bandpass', from: 900, q: 0.8 } })
    },
  },
  /** A hammer on a steel beam. The Rustworks band has no hi-hat. */
  anvil: {
    seconds: 0.9, peak: 0.6,
    build(kit) {
      kit.noise({ attack: 0.0005, decay: 0.01, gain: 0.8, filter: { type: 'bandpass', from: 5200, q: 0.8 } })
      kit.modes({ base: 987.77, ratios: BAR, ring: 0.42, gain: 0.5 })
      kit.modes({ base: 1318.51, ratios: SHEET, ring: 0.26, gain: 0.3 })
      kit.tone({ from: 240, to: 120, glide: 0.04, attack: 0.001, decay: 0.09, gain: 0.5 })
    },
  },
  cymbal: {
    seconds: 2.6, peak: 0.6,
    build(kit) {
      kit.noise({ attack: 0.001, decay: 2.2, gain: 0.7, filter: { type: 'highpass', from: 5200, to: 7400 } })
      kit.noise({ attack: 0.001, decay: 0.5, gain: 0.5, filter: { type: 'bandpass', from: 3300, q: 0.8 } })
      for (const from of [3170, 4390, 5810, 7230]) kit.tone({ type: 'square', from, attack: 0.001, decay: 0.9, gain: 0.03 })
    },
  },
  /** Air rushing in ahead of a change. Lasts exactly one bar. */
  riser: {
    seconds: 1.7, peak: 0.6,
    build(kit) {
      kit.noise({ color: 'pink', attack: 1.6, decay: 0.05, gain: 0.8, filter: { type: 'bandpass', from: 380, to: 7600, q: 1.4 } })
      kit.tone({ type: 'sawtooth', from: 164.81, to: 659.26, glide: 1.62, attack: 1.55, decay: 0.06, gain: 0.12, filter: { type: 'lowpass', from: 500, to: 5200 } })
    },
  },
  boom: {
    seconds: 2.2, peak: 0.95,
    build(kit) {
      const body = kit.through(kit.drive(2.2))
      body.tone({ from: 98, to: 32, glide: 0.5, attack: 0.002, decay: 1.8, gain: 1 })
      body.noise({ decay: 0.4, gain: 0.5, filter: { type: 'lowpass', from: 2400, to: 90 } })
    },
  },
} satisfies Record<string, Recipe>

export type DrumName = keyof typeof KIT
export const DRUMS: Record<DrumName, Recipe> = KIT
