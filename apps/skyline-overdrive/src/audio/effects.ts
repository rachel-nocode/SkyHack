import { BAR, GLASS, SHEET, type Kit } from './kit'

/**
 * Every one-off sound in the game, described as physics: what gets hit, how it rings,
 * how the air moves. Tuned sounds use notes from E minor, the key of the soundtrack.
 */
export interface Recipe {
  seconds: number
  /** How loud the loudest moment ends up, from 0 to 1. */
  peak: number
  build(kit: Kit): void
}

const NOTE = { e2: 82.41, b2: 123.47, e3: 164.81, g3: 196, b3: 246.94, e4: 329.63, g4: 392, b4: 493.88, d5: 587.33, e5: 659.26, g5: 783.99, b5: 987.77, d6: 1174.66, e6: 1318.51, b6: 1975.53 } as const

/** A dull thump: a pitch that falls fast, the way a drum or a body gives. */
function thud(kit: Kit, at: number, from: number, to: number, decay: number, gain: number): void {
  kit.tone({ at, from, to, glide: decay * 0.55, decay, gain })
}

/** The first few milliseconds of an impact, which is what makes it feel hard. */
function crack(kit: Kit, at: number, frequency: number, gain: number, decay = 0.035): void {
  kit.noise({ at, attack: 0.0008, decay, gain, filter: { type: 'bandpass', from: frequency, q: 0.8 } })
}

function swish(kit: Kit, at: number, [from, via, to]: readonly [number, number, number], length: number, gain: number): void {
  kit.noise({ at, color: 'pink', attack: length * 0.38, decay: length * 0.62, gain, filter: { type: 'bandpass', from, via, to, q: 1.3 } })
  kit.noise({ at, attack: length * 0.45, decay: length * 0.45, gain: gain * 0.1, filter: { type: 'highpass', from: 3800 } })
}

/** Metal, plastic and glass coming apart over a stretch of time. */
function wreckage(kit: Kit, from: number, to: number, pieces: number, gain: number): void {
  for (let i = 0; i < pieces; i += 1) {
    const t = i / pieces
    const at = from + (to - from) * t ** 1.3 + kit.rng.range(0, 0.05)
    const level = gain * (1 - t * 0.7) * kit.rng.range(0.5, 1)
    const pick = kit.rng.next()
    if (pick < 0.45) kit.modes({ at, base: kit.rng.range(180, 520), ratios: SHEET, ring: kit.rng.range(0.12, 0.4), gain: level * 0.5 })
    else if (pick < 0.8) crack(kit, at, kit.rng.range(700, 2600), level * 1.2, kit.rng.range(0.03, 0.09))
    else kit.modes({ at, base: kit.rng.range(2400, 4200), ratios: GLASS, ring: kit.rng.range(0.1, 0.3), gain: level * 0.22 })
  }
}

function bell(kit: Kit, at: number, frequency: number, ring: number, gain: number): void {
  kit.tone({ at, from: frequency, decay: ring, gain })
  kit.tone({ at, from: frequency * 2.001, decay: ring * 0.6, gain: gain * 0.4 })
  kit.tone({ at, from: frequency * 3.01, decay: ring * 0.3, gain: gain * 0.22 })
  kit.tone({ at, from: frequency * 5.4, decay: 0.05, gain: gain * 0.16 })
}

/** A big filtered chord that swells and falls. */
function swell(kit: Kit, notes: readonly number[], attack: number, decay: number, open: number, gain: number): void {
  const inner = kit.through(kit.drive(2.4))
  for (const from of notes) {
    for (const detune of [-9, 8]) {
      inner.tone({ type: 'sawtooth', from, detune, attack, decay, gain: gain / notes.length, filter: { type: 'lowpass', from: 140, via: open, to: 120, q: 1 } })
    }
  }
}

const RECIPES = {
  // Swings
  swingLight: { seconds: 0.32, peak: 0.42, build: (kit) => swish(kit, 0, [420, 1900, 620], 0.28, 1) },
  swingHeavy: {
    seconds: 0.5, peak: 0.55,
    build(kit) {
      swish(kit, 0, [190, 1050, 260], 0.44, 1)
      kit.noise({ color: 'brown', attack: 0.16, decay: 0.24, gain: 0.5, filter: { type: 'lowpass', from: 260 } })
    },
  },
  swingChain: {
    seconds: 0.62, peak: 0.5,
    build(kit) {
      for (const [at, gain] of [[0, 0.6], [0.14, 0.9], [0.29, 1]]) swish(kit, at, [500, 1700, 520], 0.22, gain)
      for (let i = 0; i < 16; i += 1) kit.modes({ at: 0.02 + i * 0.032 + kit.rng.range(0, 0.012), base: kit.rng.range(2300, 4600), ratios: [1, 1.71, 2.6], ring: 0.07, gain: 0.16 })
    },
  },
  swingKick: { seconds: 0.26, peak: 0.36, build: (kit) => swish(kit, 0, [260, 900, 320], 0.22, 1) },

  // Hits
  hitLight: {
    seconds: 0.55, peak: 0.82,
    build(kit) {
      const body = kit.through(kit.drive(2))
      thud(body, 0, 210, 62, 0.17, 0.9)
      body.noise({ decay: 0.08, gain: 0.7, filter: { type: 'lowpass', from: 1300, to: 240 } })
      crack(kit, 0, 2100, 0.9)
      kit.modes({ base: 910, ratios: BAR, ring: 0.24, gain: 0.3 })
    },
  },
  hitHeavy: {
    seconds: 1.1, peak: 0.95,
    build(kit) {
      const body = kit.through(kit.drive(3.2))
      thud(body, 0, 168, 40, 0.42, 1)
      body.noise({ decay: 0.24, gain: 0.9, filter: { type: 'lowpass', from: 2200, to: 130 } })
      crack(kit, 0, 1500, 1.1, 0.06)
      crack(kit, 0.018, 3200, 0.5, 0.03)
      kit.modes({ base: 470, ratios: BAR, ring: 0.62, gain: 0.36 })
      wreckage(kit, 0.05, 0.4, 6, 0.32)
    },
  },
  hitCounter: {
    seconds: 1.3, peak: 0.9,
    build(kit) {
      thud(kit, 0, 190, 44, 0.34, 0.9)
      crack(kit, 0, 2400, 1, 0.05)
      kit.modes({ base: 620, ratios: BAR, ring: 0.5, gain: 0.26 })
      bell(kit, 0, NOTE.b5, 0.9, 0.24)
      bell(kit, 0.045, NOTE.e6, 1.1, 0.24)
    },
  },
  hitKick: {
    seconds: 0.5, peak: 0.85,
    build(kit) {
      const body = kit.through(kit.drive(1.8))
      thud(body, 0, 142, 44, 0.25, 1)
      body.noise({ decay: 0.09, gain: 0.8, filter: { type: 'bandpass', from: 760, to: 300, q: 0.7 } })
      crack(kit, 0, 2500, 0.5, 0.025)
    },
  },
  blocked: {
    seconds: 1.2, peak: 0.72,
    build(kit) {
      crack(kit, 0, 3600, 0.9, 0.02)
      kit.modes({ base: 1180, ratios: BAR, ring: 0.95, gain: 0.5 })
      kit.modes({ base: 1247, ratios: BAR, ring: 0.7, gain: 0.34 })
      thud(kit, 0, 160, 80, 0.09, 0.4)
    },
  },
  /** An incoming swing. Rises, so it reads as "now" even with the picture off. */
  warning: {
    seconds: 0.42, peak: 0.5,
    build(kit) {
      kit.tone({ type: 'triangle', from: NOTE.e5, to: NOTE.e6, glide: 0.2, attack: 0.02, hold: 0.12, decay: 0.2, gain: 0.5 })
      kit.tone({ type: 'sawtooth', from: NOTE.b5, to: NOTE.b6, glide: 0.2, attack: 0.05, hold: 0.08, decay: 0.16, gain: 0.16 })
      kit.noise({ attack: 0.12, decay: 0.12, gain: 0.3, filter: { type: 'bandpass', from: 1800, to: 6400, q: 2 } })
    },
  },
  /** The big one winding up to ram. */
  ramWarning: {
    seconds: 0.85, peak: 0.62,
    build(kit) {
      const growl = kit.through(kit.drive(4), kit.filter('lowpass', 1500))
      growl.tone({ type: 'sawtooth', from: 55, to: 148, glide: 0.6, attack: 0.05, hold: 0.45, decay: 0.2, gain: 0.8 })
      growl.tone({ type: 'sawtooth', from: 82, to: 222, glide: 0.6, attack: 0.05, hold: 0.45, decay: 0.2, gain: 0.6 })
      kit.tone({ type: 'square', from: NOTE.e4, attack: 0.01, hold: 0.09, decay: 0.05, gain: 0.12 })
      kit.tone({ type: 'square', at: 0.22, from: NOTE.e4, attack: 0.01, hold: 0.09, decay: 0.05, gain: 0.12 })
    },
  },
  /** A car flashing its lights before it swings: the tyres let go and the engine screams. */
  carWarning: {
    seconds: 0.95, peak: 0.62,
    build(kit) {
      const engine = kit.through(kit.drive(4), kit.filter('lowpass', 1900))
      engine.tone({ type: 'sawtooth', from: 74, to: 190, glide: 0.62, attack: 0.04, hold: 0.5, decay: 0.22, gain: 0.7 })
      engine.tone({ type: 'sawtooth', from: 111, to: 285, glide: 0.62, attack: 0.04, hold: 0.5, decay: 0.22, gain: 0.45 })
      for (const [from, to] of [[1180, 1420], [1620, 1510]]) {
        kit.noise({ attack: 0.05, hold: 0.42, decay: 0.24, gain: 0.55, filter: { type: 'bandpass', from, to, q: 11 } })
      }
      for (const at of [0, 0.2, 0.4]) kit.tone({ type: 'square', at, from: NOTE.b4, attack: 0.008, hold: 0.07, decay: 0.05, gain: 0.1 })
    },
  },
  /** An air horn, low enough to feel. */
  truckHorn: {
    seconds: 1.4, peak: 0.66,
    build(kit) {
      const cone = kit.through(kit.filter('peaking', 620, 1, 8), kit.filter('lowpass', 2300), kit.drive(2.2))
      for (const from of [NOTE.e3 / 2, NOTE.b3 / 2, NOTE.e3, 233.08]) cone.tone({ type: 'sawtooth', from, to: from * 1.01, attack: 0.05, hold: 0.62, decay: 0.45, gain: 0.3 })
      kit.noise({ color: 'pink', attack: 0.03, hold: 0.6, decay: 0.3, gain: 0.12, filter: { type: 'bandpass', from: 1900, q: 0.8 } })
    },
  },

  // Knockouts and crashes
  knockout: {
    seconds: 2.2, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3))
      thud(body, 0, 128, 30, 0.95, 1)
      body.noise({ color: 'white', decay: 0.55, gain: 0.8, filter: { type: 'lowpass', from: 4200, to: 110 } })
      crack(kit, 0, 1900, 1, 0.07)
      wreckage(kit, 0.02, 1.2, 18, 0.55)
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.g3, NOTE.b3], 0.02, 1.5, 2600, 0.7)
    },
  },
  crash: {
    seconds: 3, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3.4))
      thud(body, 0, 150, 34, 0.7, 1)
      thud(body, 0.42, 110, 40, 0.3, 0.6)
      body.noise({ decay: 0.45, gain: 0.9, filter: { type: 'lowpass', from: 5200, to: 160 } })
      wreckage(kit, 0, 1.7, 30, 0.65)
      // Sliding to a stop.
      kit.noise({ at: 0.2, attack: 0.1, hold: 0.5, decay: 1.4, gain: 0.3, filter: { type: 'bandpass', from: 2600, to: 900, q: 1.4 } })
      kit.noise({ at: 0.2, color: 'crackle', attack: 0.05, hold: 0.8, decay: 1.2, gain: 1.6, filter: { type: 'highpass', from: 1200 } })
    },
  },
  /** The world slowing down for a big moment. */
  slowdown: {
    seconds: 1.5, peak: 0.6,
    build(kit) {
      kit.tone({ from: 74, to: 28, glide: 0.9, attack: 0.03, decay: 1.3, gain: 1 })
      kit.noise({ color: 'brown', attack: 0.05, decay: 1.1, gain: 0.7, filter: { type: 'lowpass', from: 900, to: 70 } })
    },
  },
  /** The meter is full. */
  overdriveReady: {
    seconds: 1.6, peak: 0.6,
    build(kit) {
      swell(kit, [NOTE.e3, NOTE.b3, NOTE.e4], 0.22, 0.9, 3400, 0.8)
      for (const [i, note] of [NOTE.e5, NOTE.g5, NOTE.b5, NOTE.e6].entries()) bell(kit, i * 0.055, note, 0.7, 0.26)
      thud(kit, 0, 120, 44, 0.4, 0.7)
    },
  },
  /** The world grinding down while the player catches fire. */
  overdriveOn: {
    seconds: 3, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(4))
      thud(body, 0, 150, 23, 1.9, 1)
      body.noise({ attack: 0.003, decay: 0.9, gain: 0.8, filter: { type: 'lowpass', from: 9000, to: 110 } })
      crack(kit, 0, 2600, 1, 0.04)
      kit.modes({ base: 208, ratios: SHEET, ring: 1.6, gain: 0.3 })
      // A record being stopped by hand.
      kit.tone({ type: 'sawtooth', from: NOTE.e5, to: 41.2, glide: 0.55, attack: 0.004, decay: 0.8, gain: 0.4, filter: { type: 'lowpass', from: 6000, to: 300, q: 1.6 } })
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.g3, NOTE.b3], 0.05, 2.2, 4200, 0.7)
      kit.noise({ at: 0.05, color: 'crackle', attack: 0.05, decay: 1.6, gain: 1, filter: { type: 'highpass', from: 1400 } })
    },
  },
  /** And getting going again. */
  overdriveOff: {
    seconds: 1.4, peak: 0.7,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.2, decay: 0.3, gain: 0.9, filter: { type: 'bandpass', from: 300, to: 5200, q: 0.9 } })
      kit.tone({ type: 'sawtooth', from: 41.2, to: NOTE.e4, glide: 0.24, attack: 0.18, decay: 0.2, gain: 0.35, filter: { type: 'lowpass', from: 400, to: 5000, q: 1.4 } })
      thud(kit, 0.2, 110, 40, 0.6, 0.9)
      crack(kit, 0.2, 2200, 0.6, 0.05)
    },
  },
  /** Somebody else's car leaving the road, very fast. */
  smash: {
    seconds: 2, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3.8))
      thud(body, 0, 142, 30, 0.7, 1)
      body.noise({ decay: 0.36, gain: 0.9, filter: { type: 'lowpass', from: 5200, to: 150 } })
      crack(kit, 0, 1800, 1.1, 0.07)
      kit.modes({ base: 156, ratios: SHEET, ring: 0.8, gain: 0.45 })
      wreckage(kit, 0.01, 0.9, 18, 0.6)
      swish(kit, 0.06, [700, 2600, 260], 1, 0.7)
    },
  },
  /** The camera racing back to the road after a takedown. Builds until time runs at full speed again. */
  rushBack: {
    seconds: 0.8, peak: 0.4,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.44, decay: 0.22, gain: 0.9, filter: { type: 'bandpass', from: 220, to: 3200, q: 0.9 } })
      kit.tone({ from: 44, to: 112, glide: 0.44, attack: 0.38, decay: 0.24, gain: 0.55 })
    },
  },
  /** A cloud closing around the rider: a rush of air that swallows the road, and stays for as long as nobody can see it. */
  mist: {
    seconds: 2.4, peak: 0.5,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.42, hold: 0.7, decay: 1.2, gain: 0.9, filter: { type: 'bandpass', from: 1500, via: 420, to: 260, q: 0.8 } })
      kit.noise({ color: 'brown', attack: 0.5, hold: 0.8, decay: 1, gain: 0.7, filter: { type: 'lowpass', from: 420, to: 120 } })
      kit.noise({ attack: 0.4, decay: 1.4, gain: 0.05, filter: { type: 'highpass', from: 5200 } })
    },
  },
  respawn: {
    seconds: 1, peak: 0.42,
    build(kit) {
      kit.noise({ attack: 0.35, decay: 0.45, gain: 0.35, filter: { type: 'bandpass', from: 500, to: 5200, q: 1.5 } })
      for (const [i, note] of [NOTE.e4, NOTE.b4, NOTE.e5].entries()) bell(kit, 0.1 + i * 0.09, note, 0.6, 0.3)
    },
  },
  explosion: {
    seconds: 2.8, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(4))
      thud(body, 0, 105, 24, 1.3, 1)
      body.noise({ attack: 0.004, decay: 1.4, gain: 1, filter: { type: 'lowpass', from: 7000, to: 90 } })
      kit.noise({ at: 0.04, color: 'brown', attack: 0.02, decay: 2.4, gain: 0.9, filter: { type: 'lowpass', from: 420, to: 60 } })
      crack(kit, 0, 3000, 1, 0.03)
      kit.noise({ at: 0.12, color: 'crackle', attack: 0.05, decay: 1.7, gain: 1.4, filter: { type: 'highpass', from: 900 } })
    },
  },
  /** Two cars meeting side on. */
  crunch: {
    seconds: 1.8, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3.6))
      thud(body, 0, 118, 30, 0.6, 1)
      body.noise({ decay: 0.32, gain: 1, filter: { type: 'lowpass', from: 3600, to: 140 } })
      crack(kit, 0, 1500, 1.1, 0.08)
      kit.modes({ base: 138, ratios: SHEET, ring: 0.7, gain: 0.5 })
      wreckage(kit, 0.01, 1, 16, 0.6)
    },
  },
  /** A fuel tank letting go. The bang comes from the explosion, this is what follows it out. */
  tankBurst: {
    seconds: 1.8, peak: 0.8,
    build(kit) {
      kit.noise({ attack: 0.01, decay: 1.5, gain: 0.9, filter: { type: 'bandpass', from: 4200, to: 620, q: 0.8 } })
      kit.modes({ base: 96, ratios: SHEET, ring: 0.9, gain: 0.6 })
      thud(kit, 0, 150, 40, 0.5, 0.9)
    },
  },
  /** An empty steel drum hitting the road, then rolling. */
  barrelRoll: {
    seconds: 1.2, peak: 0.6,
    build(kit) {
      for (const [at, gain] of [[0, 1], [0.19, 0.6], [0.33, 0.45], [0.45, 0.35], [0.56, 0.28], [0.66, 0.22]]) {
        kit.modes({ at, base: 176, ratios: [1, 1.59, 2.14, 2.92, 4.1], ring: 0.3, gain: gain * 0.6 })
        crack(kit, at, 900, gain * 0.7, 0.03)
      }
      kit.noise({ at: 0.1, color: 'brown', attack: 0.1, hold: 0.4, decay: 0.5, gain: 0.8, filter: { type: 'bandpass', from: 210, q: 1.4 } })
    },
  },
  /** The same drum, sent back with a swing. */
  bat: {
    seconds: 1.3, peak: 0.9,
    build(kit) {
      thud(kit, 0, 190, 60, 0.2, 0.9)
      crack(kit, 0, 2300, 1, 0.03)
      kit.modes({ base: 262, ratios: [1, 1.59, 2.14, 2.92, 4.1, 5.6], ring: 0.95, gain: 0.55 })
      swish(kit, 0.03, [500, 2400, 900], 0.5, 0.5)
    },
  },
  /** Forty tonnes of steel landing on the road. */
  gateSlam: {
    seconds: 3.4, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(4))
      thud(body, 0, 84, 22, 1.5, 1)
      body.noise({ color: 'brown', decay: 1.1, gain: 1, filter: { type: 'lowpass', from: 900, to: 60 } })
      crack(kit, 0, 1100, 1.1, 0.09)
      kit.modes({ base: 62, ratios: SHEET, ring: 2.6, gain: 0.7 })
      kit.modes({ base: 149, ratios: BAR, ring: 1.7, gain: 0.3 })
      thud(kit, 0.16, 70, 30, 0.5, 0.5)
      kit.noise({ at: 0.03, color: 'crackle', attack: 0.02, decay: 1.4, gain: 1, filter: { type: 'bandpass', from: 2200, q: 0.6 } })
    },
  },

  // The road
  scrape: {
    seconds: 0.55, peak: 0.55,
    build(kit) {
      const grind = kit.through(kit.drive(2.6))
      grind.noise({ attack: 0.006, hold: 0.1, decay: 0.32, gain: 0.7, filter: { type: 'bandpass', from: 3100, to: 2100, q: 2.4 } })
      grind.noise({ color: 'crackle', attack: 0.004, hold: 0.12, decay: 0.3, gain: 2.2, filter: { type: 'bandpass', from: 5200, q: 0.9 } })
      kit.modes({ base: 340, ratios: SHEET, ring: 0.3, gain: 0.22 })
      thud(kit, 0, 150, 70, 0.12, 0.5)
    },
  },
  bump: {
    seconds: 0.6, peak: 0.8,
    build(kit) {
      const body = kit.through(kit.drive(2))
      thud(body, 0, 138, 52, 0.22, 1)
      body.noise({ decay: 0.1, gain: 0.7, filter: { type: 'lowpass', from: 900, to: 200 } })
      kit.modes({ base: 212, ratios: SHEET, ring: 0.34, gain: 0.4 })
      crack(kit, 0.012, 1700, 0.5)
    },
  },
  /** Two notes dropping as the car falls behind, the way a real horn does. */
  horn: {
    seconds: 0.75, peak: 0.34,
    build(kit) {
      const cone = kit.through(kit.filter('peaking', 1300, 1, 9), kit.filter('lowpass', 3400), kit.drive(1.6))
      for (const from of [NOTE.g4, NOTE.b4]) {
        cone.tone({ type: 'sawtooth', from, to: from * 0.86, glide: 0.4, attack: 0.012, hold: 0.32, decay: 0.32, gain: 0.35 })
      }
    },
  },
  passBy: {
    seconds: 0.62, peak: 0.42,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.09, decay: 0.45, gain: 1, filter: { type: 'bandpass', from: 1500, to: 260, q: 0.9 } })
      kit.noise({ color: 'brown', attack: 0.07, decay: 0.4, gain: 0.8, filter: { type: 'lowpass', from: 500, to: 90 } })
    },
  },
  leap: {
    seconds: 1.5, peak: 0.6,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.5, decay: 0.9, gain: 0.9, filter: { type: 'bandpass', from: 260, via: 2400, to: 500, q: 0.9 } })
      kit.tone({ from: 90, to: 34, glide: 1.1, attack: 0.05, decay: 1.3, gain: 0.8 })
    },
  },
  landLight: {
    seconds: 0.4, peak: 0.5,
    build(kit) {
      thud(kit, 0, 105, 46, 0.18, 1)
      kit.noise({ decay: 0.08, gain: 0.4, filter: { type: 'lowpass', from: 700, to: 160 } })
      kit.modes({ base: 1900, ratios: [1, 1.7, 2.9], ring: 0.07, gain: 0.12 })
    },
  },
  landHeavy: {
    seconds: 0.85, peak: 0.9,
    build(kit) {
      const body = kit.through(kit.drive(2.6))
      thud(body, 0, 122, 34, 0.42, 1)
      body.noise({ decay: 0.2, gain: 0.8, filter: { type: 'lowpass', from: 1500, to: 120 } })
      // Springs bottom out, then the tyres bite.
      kit.modes({ at: 0.03, base: 380, ratios: SHEET, ring: 0.2, gain: 0.24 })
      kit.noise({ at: 0.05, attack: 0.01, decay: 0.2, gain: 0.34, filter: { type: 'bandpass', from: 2300, to: 1500, q: 5 } })
    },
  },
  thunderNear: {
    seconds: 4.5, peak: 0.95,
    build(kit) {
      for (const [at, gain] of [[0, 1], [0.06, 0.7], [0.15, 0.85], [0.31, 0.5]]) kit.noise({ at, attack: 0.002, decay: 0.16, gain, filter: { type: 'highpass', from: 900, to: 300 } })
      rumble(kit, 0.05, 4, 420)
    },
  },
  thunderFar: { seconds: 5, peak: 0.6, build: (kit) => rumble(kit, 0, 4.6, 190) },

  // Speed
  ignite: {
    seconds: 1.5, peak: 0.8,
    build(kit) {
      const roar = kit.through(kit.drive(2.2))
      roar.noise({ color: 'pink', attack: 0.05, hold: 0.12, decay: 1, gain: 1, filter: { type: 'lowpass', from: 320, via: 5200, to: 600, q: 1.2 } })
      roar.tone({ type: 'sawtooth', from: 62, to: 124, glide: 0.5, attack: 0.05, decay: 1, gain: 0.4, filter: { type: 'lowpass', from: 300, to: 1400 } })
      thud(kit, 0, 90, 36, 0.5, 0.9)
      kit.tone({ from: 1100, to: 3600, glide: 0.7, attack: 0.1, decay: 0.8, gain: 0.05 })
    },
  },
  pad: {
    seconds: 1.1, peak: 0.66,
    build(kit) {
      const zap = kit.through(kit.filter('lowpass', 5200))
      zap.tone({ type: 'sawtooth', from: 160, to: 1250, glide: 0.22, attack: 0.004, decay: 0.34, gain: 0.4 })
      kit.noise({ color: 'pink', attack: 0.03, decay: 0.8, gain: 0.9, filter: { type: 'bandpass', from: 700, via: 3400, to: 700, q: 0.9 } })
      for (const [i, note] of [NOTE.e5, NOTE.b5, NOTE.e6].entries()) bell(kit, i * 0.055, note, 0.4, 0.22)
      thud(kit, 0, 110, 44, 0.34, 0.8)
    },
  },
  empty: {
    seconds: 0.26, peak: 0.36,
    build(kit) {
      for (const at of [0, 0.09]) {
        crack(kit, at, 1400, 0.8, 0.02)
        thud(kit, at, 180, 110, 0.05, 0.6)
      }
    },
  },
  /** Unburnt fuel popping in the exhaust when the throttle shuts. */
  backfire: {
    seconds: 0.42, peak: 0.6,
    build(kit) {
      const pipe = kit.through(kit.drive(3), kit.filter('peaking', 230, 2, 8))
      for (const [at, gain] of [[0, 0.7], [0.07, 1], [0.12, 0.5], [0.2, 0.75]]) {
        pipe.noise({ at, attack: 0.001, decay: 0.05, gain, filter: { type: 'lowpass', from: 2400, to: 300 } })
        thud(pipe, at, 160, 70, 0.05, gain * 0.7)
      }
    },
  },

  // Pickups and gadgets
  pickNitro: {
    seconds: 0.9, peak: 0.55,
    build(kit) {
      for (const [i, note] of [NOTE.e5, NOTE.b5, NOTE.e6].entries()) bell(kit, i * 0.06, note, 0.5, 0.4)
      kit.noise({ attack: 0.06, decay: 0.5, gain: 0.2, filter: { type: 'highpass', from: 2600, to: 7000 } })
    },
  },
  pickRepair: {
    seconds: 1, peak: 0.52,
    build: (kit) => [NOTE.g4, NOTE.b4, NOTE.d5, NOTE.g5].forEach((note, i) => bell(kit, i * 0.07, note, 0.6, 0.4)),
  },
  pickWeapon: {
    seconds: 1, peak: 0.66,
    build(kit) {
      kit.noise({ attack: 0.05, decay: 0.06, gain: 0.5, filter: { type: 'bandpass', from: 2600, to: 6800, q: 2.4 } })
      kit.modes({ at: 0.09, base: 1320, ratios: BAR, ring: 0.6, gain: 0.34 })
      crack(kit, 0.09, 2800, 0.8, 0.02)
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3], 0.09, 0.6, 1500, 0.5)
    },
  },
  /** A cell clicking into the box, and the charge running in. */
  pickCell: {
    seconds: 1.1, peak: 0.56,
    build(kit) {
      crack(kit, 0, 1700, 0.7, 0.02)
      kit.tone({ type: 'sawtooth', at: 0.03, from: NOTE.e3, to: NOTE.e5, glide: 0.42, attack: 0.05, hold: 0.3, decay: 0.2, gain: 0.22, filter: { type: 'lowpass', from: 420, to: 3400 } })
      for (const [i, note] of [NOTE.e5, NOTE.g5, NOTE.b5].entries()) bell(kit, 0.34 + i * 0.05, note, 0.5, 0.3)
    },
  },
  /** The box taking a charge off a wreck. Quiet, because there is a lot going on. */
  charge: {
    seconds: 0.8, peak: 0.34,
    build(kit) {
      kit.tone({ type: 'triangle', from: NOTE.e4, to: NOTE.e6, glide: 0.4, attack: 0.05, hold: 0.24, decay: 0.24, gain: 0.5 })
      kit.noise({ attack: 0.2, decay: 0.3, gain: 0.12, filter: { type: 'bandpass', from: 1600, to: 6800, q: 3 } })
    },
  },
  /** The box is nearly empty. */
  chargeLow: {
    seconds: 1.2, peak: 0.46,
    build(kit) {
      for (const at of [0, 0.32, 0.64]) {
        kit.tone({ type: 'square', at, from: NOTE.b5, hold: 0.09, decay: 0.05, gain: 0.3, filter: { type: 'lowpass', from: 3600 } })
        kit.tone({ type: 'square', at: at + 0.13, from: NOTE.g5, hold: 0.09, decay: 0.05, gain: 0.3, filter: { type: 'lowpass', from: 3600 } })
      }
    },
  },
  /** The box running dry: everything winds down to one long note. */
  powerDown: {
    seconds: 3.4, peak: 0.6,
    build(kit) {
      kit.tone({ type: 'sawtooth', from: NOTE.e4, to: 41, glide: 1.5, attack: 0.02, hold: 0.7, decay: 0.8, gain: 0.5, filter: { type: 'lowpass', from: 2600, to: 160 } })
      kit.tone({ at: 0.9, from: NOTE.b5, attack: 0.04, hold: 1.5, decay: 0.7, gain: 0.16 })
      thud(kit, 0, 90, 30, 0.8, 0.8)
    },
  },
  snap: {
    seconds: 0.6, peak: 0.7,
    build(kit) {
      crack(kit, 0, 1900, 1, 0.03)
      crack(kit, 0.035, 1200, 0.7, 0.05)
      kit.modes({ base: 760, ratios: BAR, ring: 0.2, gain: 0.4 })
      kit.modes({ at: 0.13, base: 1130, ratios: BAR, ring: 0.3, gain: 0.2 })
    },
  },
  mineDrop: {
    seconds: 0.5, peak: 0.5,
    build(kit) {
      thud(kit, 0, 170, 90, 0.08, 0.7)
      kit.modes({ base: 520, ratios: SHEET, ring: 0.12, gain: 0.3 })
      for (const at of [0.1, 0.2]) kit.tone({ type: 'square', at, from: NOTE.b6, hold: 0.03, decay: 0.03, gain: 0.16 })
    },
  },
  mineBeep: { seconds: 0.12, peak: 0.3, build: (kit) => kit.tone({ type: 'square', from: NOTE.b6, hold: 0.035, decay: 0.05, gain: 0.5, filter: { type: 'lowpass', from: 5000 } }) },
  enraged: {
    seconds: 2.2, peak: 0.85,
    build(kit) {
      swell(kit, [NOTE.e2, 87.31, NOTE.b2, 233.08], 0.5, 1.4, 3800, 1)
      for (let i = 0; i < 9; i += 1) {
        const at = kit.rng.range(0, 1.1)
        kit.noise({ at, attack: 0.002, decay: kit.rng.range(0.03, 0.12), gain: 0.5, filter: { type: 'bandpass', from: kit.rng.range(1800, 6000), q: 4 } })
      }
      thud(kit, 0.45, 100, 30, 1.1, 0.9)
    },
  },
  heartbeat: {
    seconds: 0.5, peak: 0.5,
    build(kit) {
      thud(kit, 0, 74, 40, 0.16, 1)
      thud(kit, 0.17, 64, 36, 0.2, 0.75)
    },
  },

  // Race signals
  count: {
    seconds: 0.5, peak: 0.5,
    build(kit) {
      kit.tone({ type: 'triangle', from: NOTE.e5, hold: 0.09, decay: 0.22, gain: 0.6 })
      kit.tone({ from: NOTE.e4, hold: 0.09, decay: 0.24, gain: 0.5 })
      thud(kit, 0, 120, 60, 0.14, 0.6)
    },
  },
  go: {
    seconds: 1.2, peak: 0.66,
    build(kit) {
      for (const note of [NOTE.e5, NOTE.b5, NOTE.e6]) kit.tone({ type: 'triangle', from: note, hold: 0.24, decay: 0.7, gain: 0.34 })
      thud(kit, 0, 140, 40, 0.4, 0.8)
    },
  },
  placeUp: { seconds: 0.6, peak: 0.36, build: (kit) => [NOTE.b4, NOTE.e5].forEach((note, i) => bell(kit, i * 0.08, note, 0.36, 0.5)) },
  placeDown: { seconds: 0.6, peak: 0.3, build: (kit) => [NOTE.e4, NOTE.b3].forEach((note, i) => bell(kit, i * 0.09, note, 0.36, 0.5)) },
  stretch: {
    seconds: 2.6, peak: 0.6,
    build(kit) {
      swell(kit, [NOTE.e2 / 2, NOTE.e2, NOTE.b2, NOTE.e3], 0.12, 2.2, 900, 1)
      kit.noise({ attack: 0.02, decay: 1.6, gain: 0.12, filter: { type: 'highpass', from: 4200 } })
    },
  },
  /** More of them on the way. */
  waveIn: {
    seconds: 1.8, peak: 0.72,
    build(kit) {
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, 174.61], 0.06, 1.3, 2300, 1)
      for (const [at, gain] of [[0, 1], [0.21, 0.7], [0.31, 0.9]]) thud(kit, at, 128, 42, 0.3, gain)
    },
  },
  /** The road is clear. */
  waveClear: {
    seconds: 1.5, peak: 0.5,
    build(kit) {
      for (const [i, note] of [NOTE.e4, NOTE.g4, NOTE.b4, NOTE.e5].entries()) bell(kit, i * 0.075, note, 0.8, 0.34)
      swell(kit, [NOTE.e3, NOTE.g3, NOTE.b3], 0.08, 1.1, 1700, 0.4)
    },
  },
  firework: {
    seconds: 1.8, peak: 0.6,
    build(kit) {
      thud(kit, 0, 96, 34, 0.5, 1)
      kit.noise({ decay: 0.4, gain: 0.6, filter: { type: 'lowpass', from: 2600, to: 160 } })
      kit.noise({ at: 0.16, color: 'crackle', attack: 0.12, decay: 1.2, gain: 1.5, filter: { type: 'highpass', from: 2400 } })
    },
  },

  /** The photographer at the finish line: the shutter opens, the flash pops, the shutter closes. */
  shutter: {
    seconds: 0.6, peak: 0.6,
    build(kit) {
      crack(kit, 0, 2700, 1, 0.014)
      thud(kit, 0, 230, 110, 0.05, 0.5)
      kit.noise({ at: 0.012, attack: 0.001, decay: 0.13, gain: 0.5, filter: { type: 'lowpass', from: 5200, to: 500 } })
      crack(kit, 0.085, 1900, 0.9, 0.02)
      thud(kit, 0.085, 190, 90, 0.06, 0.5)
      kit.tone({ at: 0.1, from: 3100, to: 6400, glide: 0.4, attack: 0.08, decay: 0.36, gain: 0.03 })
    },
  },
  /** Somebody opening the channel on the helmet radio. */
  radioOn: {
    seconds: 0.34, peak: 0.3,
    build(kit) {
      const speaker = kit.through(kit.filter('bandpass', 1900, 0.9), kit.drive(2))
      speaker.noise({ attack: 0.002, hold: 0.05, decay: 0.1, gain: 0.6 })
      speaker.tone({ type: 'square', at: 0.09, from: NOTE.e5, hold: 0.04, decay: 0.03, gain: 0.3 })
      speaker.tone({ type: 'square', at: 0.16, from: NOTE.b5, hold: 0.05, decay: 0.05, gain: 0.3 })
    },
  },
  radioOff: {
    seconds: 0.3, peak: 0.2,
    build(kit) {
      const speaker = kit.through(kit.filter('bandpass', 1900, 0.9), kit.drive(2))
      speaker.tone({ type: 'square', from: NOTE.e5, hold: 0.04, decay: 0.03, gain: 0.3 })
      speaker.noise({ at: 0.06, attack: 0.002, hold: 0.04, decay: 0.12, gain: 0.5 })
    },
  },

  // Menus
  uiMove: { seconds: 0.09, peak: 0.24, build: (kit) => kit.tone({ type: 'triangle', from: NOTE.b5, decay: 0.05, gain: 0.6 }) },
  uiConfirm: {
    seconds: 0.6, peak: 0.5,
    build(kit) {
      thud(kit, 0, 150, 70, 0.1, 0.7)
      for (const [i, note] of [NOTE.e5, NOTE.b5].entries()) bell(kit, i * 0.06, note, 0.3, 0.42)
    },
  },
  uiBack: { seconds: 0.4, peak: 0.34, build: (kit) => [NOTE.b4, NOTE.e4].forEach((note, i) => bell(kit, i * 0.06, note, 0.2, 0.42)) },
  uiTick: { seconds: 0.05, peak: 0.2, build: (kit) => crack(kit, 0, 2800, 1, 0.012) },
  uiStamp: {
    seconds: 0.9, peak: 0.85,
    build(kit) {
      const body = kit.through(kit.drive(2.4))
      thud(body, 0, 150, 42, 0.36, 1)
      body.noise({ decay: 0.12, gain: 0.7, filter: { type: 'lowpass', from: 2600, to: 200 } })
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, 207.65], 0.01, 0.8, 2200, 0.6)
    },
  },
} satisfies Record<string, Recipe>

/** Thunder rolls because the sound arrives from all along the bolt, not from one point. */
function rumble(kit: Kit, at: number, length: number, tone: number): void {
  for (let i = 0; i < 7; i += 1) {
    const start = at + (i / 7) * length * 0.55 * kit.rng.range(0.7, 1.2)
    kit.noise({
      at: start, color: 'brown', attack: kit.rng.range(0.03, 0.2), decay: kit.rng.range(0.7, 1.6), gain: kit.rng.range(0.5, 1) * (1 - i * 0.09),
      filter: { type: 'lowpass', from: tone * kit.rng.range(0.7, 1.4), to: tone * 0.4 },
    })
  }
}

export type EffectName = keyof typeof RECIPES
export const EFFECTS: Record<EffectName, Recipe> = RECIPES
