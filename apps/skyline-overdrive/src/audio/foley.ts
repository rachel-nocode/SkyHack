import type { Kit } from './kit'

/**
 * The gestures that most sounds are made of: things being hit, moved, dropped or let go.
 * None of them whistles, bleeps or chimes. A clean note sounds like a toy, and nobody on this road is playing.
 */

/** Notes from E minor, the key of the soundtrack, and the F above each E that sets teeth on edge. */
export const NOTE = { e2: 82.41, f2: 87.31, b2: 123.47, e3: 164.81, f3: 174.61, g3: 196, b3: 246.94, e4: 329.63, f4: 349.23 } as const

/** A dull thump: a pitch that falls fast, the way a drum or a body gives. */
export function thud(kit: Kit, at: number, from: number, to: number, decay: number, gain: number): void {
  kit.tone({ at, from, to, glide: decay * 0.55, decay, gain })
}

/** The air that a blow pushes away. It carries the weight on a phone, whose small speaker cannot play a thud. */
export function whump(kit: Kit, at: number, pitch: number, decay: number, gain: number): void {
  kit.noise({ at, color: 'pink', attack: 0.0015, decay, gain, filter: { type: 'bandpass', from: pitch * 1.6, to: pitch * 0.7, q: 0.8 } })
  kit.tone({ at, type: 'triangle', from: pitch, to: pitch * 0.6, glide: decay * 0.6, decay: decay * 0.8, gain: gain * 0.4 })
}

/** The first few milliseconds of an impact, which is what makes it feel hard. */
export function crack(kit: Kit, at: number, frequency: number, gain: number, decay = 0.035): void {
  kit.noise({ at, attack: 0.0008, decay, gain, filter: { type: 'bandpass', from: frequency, q: 0.8 } })
}

const PITCHES = 16

/**
 * Steel in a fist or on its bolts: a crowd of pitches that dies before the ear can pick a note out of it.
 * With only a few of them, left to ring, the same steel is a glockenspiel.
 */
export function steel(kit: Kit, at: number, size: number, ring: number, gain: number): void {
  const { rng } = kit
  for (let i = 0; i < PITCHES; i += 1) {
    const from = size * (1 + i * 0.53 * rng.range(0.8, 1.2))
    kit.tone({ at, from, attack: 0.0008, decay: (ring * rng.range(0.55, 1)) / (1 + i * 0.14), gain: (gain * rng.range(0.45, 1)) / (1 + i * 0.1) })
  }
  kit.noise({ at, attack: 0.0006, decay: ring * 0.4, gain: gain * 1.6, filter: { type: 'bandpass', from: size * 4.5, to: size * 2.5, q: 0.6 } })
}

/** Air closing behind something that moves fast. */
export function swish(kit: Kit, at: number, [from, via, to]: readonly [number, number, number], length: number, gain: number): void {
  kit.noise({ at, color: 'pink', attack: length * 0.38, decay: length * 0.62, gain, filter: { type: 'bandpass', from, via, to, q: 0.9 } })
  kit.noise({ at, color: 'brown', attack: length * 0.42, decay: length * 0.5, gain: gain * 0.5, filter: { type: 'lowpass', from: via * 0.5, to } })
}

/** Something clicking into place: the catch, then the weight behind it. 1 fits in a hand, 2 is a door. */
export function latch(kit: Kit, at: number, weight: number, gain: number): void {
  const home = at + 0.038 * weight
  crack(kit, at, 2600 / weight, gain * 0.5, 0.007)
  steel(kit, at, 700 / weight, 0.03, gain * 0.07)
  crack(kit, home, 1300 / weight, gain * 0.8, 0.014)
  steel(kit, home, 380 / weight, 0.06 * weight, gain * 0.12)
  whump(kit, home, 320 / weight, 0.06 * weight, gain)
}

/** Gas getting out through a small hole. */
export function hiss(kit: Kit, at: number, decay: number, gain: number): void {
  kit.noise({ at, attack: 0.006, decay, gain, filter: { type: 'highpass', from: 4200, to: 2200 } })
  kit.noise({ at, color: 'pink', attack: 0.01, decay: decay * 0.7, gain: gain * 0.6, filter: { type: 'bandpass', from: 1700, to: 900, q: 0.8 } })
}

/** Current building up in a coil. It gets louder and rougher, never higher. */
export function hum(kit: Kit, at: number, length: number, gain: number): void {
  const coil = kit.through(kit.drive(3), kit.filter('lowpass', 1900))
  for (const [from, detune] of [[NOTE.e2, -7], [NOTE.e2, 8], [NOTE.e3, 3]]) {
    coil.tone({ type: 'sawtooth', at, from, detune, attack: length * 0.75, decay: length * 0.4, gain: gain * 0.4, filter: { type: 'lowpass', from: 240, to: 1900 } })
  }
  kit.noise({ at, color: 'crackle', attack: length * 0.6, decay: length * 0.55, gain: gain * 1.6, filter: { type: 'highpass', from: 2200 } })
}

/** Current jumping through the air: one hard snap, then a ragged tail of small ones over a rough buzz. */
export function arc(kit: Kit, at: number, length: number, gain: number): void {
  const { rng } = kit
  crack(kit, at, 2300, gain * 1.2, 0.012)
  whump(kit, at, 350, 0.08, gain)
  const snaps = Math.ceil(length * 80)
  for (let i = 0; i < snaps; i += 1) {
    const t = i / snaps
    crack(kit, at + length * t + rng.range(0, 0.012), rng.range(700, 3600), gain * (1 - t) * rng.range(0.2, 0.9), rng.range(0.003, 0.01))
  }
  const coil = kit.through(kit.drive(5), kit.filter('lowpass', 2200))
  for (const detune of [-14, 11]) coil.tone({ type: 'sawtooth', at, from: NOTE.b2, detune, decay: length, gain: gain * 0.3, filter: { type: 'bandpass', from: 900, to: 320, q: 0.7 } })
}

/** Rubber losing its grip. It howls at several pitches at once, and drifts between them. */
export function skid(kit: Kit, at: number, length: number, gain: number): void {
  for (const [from, to, level] of [[720, 610, 0.8], [980, 1120, 1], [1340, 1190, 0.7], [1830, 1980, 0.4]]) {
    kit.noise({ at, attack: 0.03, hold: length * 0.5, decay: length * 0.45, gain: gain * level, filter: { type: 'bandpass', from, to, q: 7 } })
  }
  kit.noise({ at, color: 'pink', attack: 0.02, hold: length * 0.45, decay: length * 0.5, gain: gain * 0.6, filter: { type: 'bandpass', from: 1500, q: 0.7 } })
}

/** Two notes too close together. Every alarm in the game is made of this one buzz. */
export function alarm(kit: Kit, at: number, length: number, gain: number): void {
  const horn = kit.through(kit.drive(2.4), kit.filter('lowpass', 1500))
  for (const from of [NOTE.e4, NOTE.f4]) horn.tone({ type: 'sawtooth', at, from, attack: 0.004, hold: length, decay: 0.05, gain })
}

/** Metal, plastic and glass coming apart over a stretch of time. */
export function wreckage(kit: Kit, from: number, to: number, pieces: number, gain: number): void {
  const { rng } = kit
  for (let i = 0; i < pieces; i += 1) {
    const t = i / pieces
    const at = from + (to - from) * t ** 1.3 + rng.range(0, 0.05)
    const level = gain * (1 - t * 0.7) * rng.range(0.5, 1)
    const pick = rng.next()
    if (pick < 0.45) steel(kit, at, rng.range(170, 480), rng.range(0.06, 0.18), level * 0.2)
    else if (pick < 0.8) crack(kit, at, rng.range(600, 2300), level * 1.2, rng.range(0.03, 0.09))
    else kit.noise({ at, attack: 0.0008, decay: rng.range(0.02, 0.07), gain: level * 0.6, filter: { type: 'highpass', from: rng.range(3600, 6000) } })
  }
}

/** A big filtered chord that swells and falls. */
export function swell(kit: Kit, notes: readonly number[], attack: number, decay: number, open: number, gain: number): void {
  const inner = kit.through(kit.drive(2.4))
  for (const from of notes) {
    for (const detune of [-9, 8]) {
      inner.tone({ type: 'sawtooth', from, detune, attack, decay, gain: gain / notes.length, filter: { type: 'lowpass', from: 140, via: open, to: 120, q: 1 } })
    }
  }
}
