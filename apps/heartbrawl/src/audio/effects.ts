import { alarm, arc, crack, hiss, hum, latch, NOTE, skid, steel, swell, swish, thud, whump, wreckage } from './foley'
import { SHEET, type Kit } from './kit'

/**
 * Every one-off sound in the game, described as physics: what gets hit, how it gives,
 * how the air moves. What has a pitch is low, and in tune with the soundtrack.
 */
export interface Recipe {
  seconds: number
  /** How loud the loudest moment ends up, from 0 to 1. */
  peak: number
  build(kit: Kit): void
}

const RECIPES = {
  // Swings
  swingLight: { seconds: 0.32, peak: 0.3, build: (kit) => swish(kit, 0, [240, 1050, 320], 0.28, 1) },
  swingHeavy: { seconds: 0.5, peak: 0.4, build: (kit) => swish(kit, 0, [130, 680, 170], 0.46, 1) },
  swingChain: {
    seconds: 0.62, peak: 0.28,
    build(kit) {
      for (const [at, gain] of [[0, 0.6], [0.14, 0.9], [0.29, 1]]) swish(kit, at, [320, 1250, 340], 0.22, gain)
      // The links slapping each other.
      for (let i = 0; i < 14; i += 1) crack(kit, 0.02 + i * 0.036 + kit.rng.range(0, 0.014), kit.rng.range(1300, 3200), kit.rng.range(0.15, 0.4), kit.rng.range(0.006, 0.014))
      steel(kit, 0.31, 620, 0.06, 0.05)
    },
  },
  swingKick: { seconds: 0.26, peak: 0.24, build: (kit) => swish(kit, 0, [160, 580, 200], 0.22, 1) },

  // Hits
  hitLight: {
    seconds: 0.6, peak: 0.84,
    build(kit) {
      const road = kit.room(0.3, 0.3)
      const body = road.through(kit.drive(2.6))
      thud(body, 0, 160, 58, 0.16, 0.9)
      whump(body, 0, 400, 0.1, 1.3)
      crack(road, 0, 1700, 0.9, 0.02)
      steel(road, 0, 540, 0.08, 0.12)
    },
  },
  hitHeavy: {
    seconds: 1.1, peak: 0.95,
    build(kit) {
      const road = kit.room(0.45, 0.35)
      const body = road.through(kit.drive(3.4))
      thud(body, 0, 140, 38, 0.42, 1)
      whump(body, 0, 330, 0.2, 1.1)
      body.noise({ decay: 0.24, gain: 0.8, filter: { type: 'lowpass', from: 2300, to: 130 } })
      crack(road, 0, 1400, 1.1, 0.05)
      crack(road, 0.018, 2900, 0.5, 0.025)
      steel(road, 0, 320, 0.18, 0.15)
      wreckage(road, 0.05, 0.42, 6, 0.34)
    },
  },
  /** The blow that was meant for the player, going back with interest. */
  hitCounter: {
    seconds: 1.3, peak: 1,
    build(kit) {
      const road = kit.room(0.6, 0.4)
      const body = road.through(kit.drive(3.6))
      thud(body, 0, 150, 34, 0.6, 0.85)
      whump(body, 0, 370, 0.24, 1.5)
      crack(road, 0, 2100, 1.1, 0.035)
      steel(road, 0, 390, 0.26, 0.18)
      // One edge sliding off the other.
      road.noise({ at: 0.012, attack: 0.004, decay: 0.32, gain: 0.45, filter: { type: 'bandpass', from: 4600, to: 1700, q: 1.8 } })
      swell(road, [NOTE.e2, NOTE.b2, NOTE.e3], 0.01, 0.9, 1100, 0.5)
    },
  },
  hitKick: {
    seconds: 0.55, peak: 0.86,
    build(kit) {
      const road = kit.room(0.3, 0.3)
      const body = road.through(kit.drive(2.2))
      thud(body, 0, 128, 42, 0.26, 1)
      whump(body, 0, 290, 0.12, 1.5)
      body.noise({ decay: 0.09, gain: 0.8, filter: { type: 'bandpass', from: 640, to: 250, q: 0.7 } })
      crack(road, 0, 1900, 0.4, 0.02)
    },
  },
  blocked: {
    seconds: 0.8, peak: 0.92,
    build(kit) {
      const road = kit.room(0.4, 0.35)
      crack(road, 0, 2900, 0.9, 0.014)
      steel(road, 0, 560, 0.26, 0.2)
      steel(road, 0.007, 830, 0.15, 0.13)
      road.noise({ at: 0.01, attack: 0.003, decay: 0.2, gain: 0.35, filter: { type: 'bandpass', from: 3900, to: 2000, q: 1.6 } })
      thud(road, 0, 140, 66, 0.1, 0.5)
      whump(road, 0, 350, 0.09, 1.1)
    },
  },
  /** Somebody drawing back for a swing: a grip tightening, and a breath that stops short. Rises, so it reads as "now" even with the picture off. */
  warning: {
    seconds: 0.42, peak: 0.62,
    build(kit) {
      latch(kit, 0, 0.8, 0.5)
      kit.noise({ color: 'pink', attack: 0.32, decay: 0.03, gain: 1.1, filter: { type: 'bandpass', from: 520, to: 3600, q: 0.9 } })
      const nerves = kit.through(kit.drive(3), kit.filter('lowpass', 1800))
      for (const from of [NOTE.e3, NOTE.f3, NOTE.e4]) nerves.tone({ type: 'sawtooth', from, attack: 0.31, decay: 0.04, gain: 0.26 })
      crack(kit, 0.325, 2200, 0.8, 0.016)
      whump(kit, 0.325, 380, 0.07, 0.8)
    },
  },
  /** The big one winding up to ram. */
  ramWarning: {
    seconds: 0.85, peak: 0.66,
    build(kit) {
      const growl = kit.through(kit.drive(4), kit.filter('lowpass', 1300))
      for (const [from, to, gain] of [[55, 112, 0.8], [56.2, 115, 0.5], [82, 168, 0.6]]) {
        growl.tone({ type: 'sawtooth', from, to, glide: 0.62, attack: 0.05, hold: 0.45, decay: 0.2, gain })
      }
      kit.noise({ color: 'pink', attack: 0.5, decay: 0.2, gain: 0.5, filter: { type: 'bandpass', from: 320, to: 1500, q: 0.8 } })
    },
  },
  /** A car flashing its lights before it swings: the engine roars and the tyres let go. */
  carWarning: {
    seconds: 0.95, peak: 0.66,
    build(kit) {
      const engine = kit.through(kit.drive(4), kit.filter('lowpass', 1500))
      for (const [from, to, gain] of [[62, 126, 0.7], [63.4, 129, 0.45], [93, 189, 0.45]]) {
        engine.tone({ type: 'sawtooth', from, to, glide: 0.62, attack: 0.04, hold: 0.5, decay: 0.22, gain })
      }
      skid(kit, 0.02, 0.8, 0.4)
    },
  },
  /** An air horn, low enough to feel. */
  truckHorn: {
    seconds: 1.4, peak: 0.52,
    build(kit) {
      const cone = kit.room(0.7, 0.4).through(kit.filter('peaking', 520, 1, 7), kit.filter('lowpass', 1900), kit.drive(2.6))
      for (const from of [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.f3]) cone.tone({ type: 'sawtooth', from, to: from * 0.985, attack: 0.06, hold: 0.62, decay: 0.45, gain: 0.3 })
      kit.noise({ color: 'pink', attack: 0.03, hold: 0.6, decay: 0.3, gain: 0.14, filter: { type: 'bandpass', from: 1500, q: 0.8 } })
    },
  },

  // Knockouts and crashes
  knockout: {
    seconds: 2.2, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3))
      thud(body, 0, 128, 30, 0.95, 1)
      whump(body, 0, 340, 0.34, 1)
      body.noise({ color: 'white', decay: 0.55, gain: 0.8, filter: { type: 'lowpass', from: 4200, to: 110 } })
      crack(kit, 0, 1900, 1, 0.07)
      wreckage(kit, 0.02, 1.2, 18, 0.55)
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.g3, NOTE.b3], 0.02, 1.5, 2200, 0.7)
    },
  },
  crash: {
    seconds: 3, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3.4))
      thud(body, 0, 150, 34, 0.7, 1)
      whump(body, 0, 330, 0.3, 1)
      thud(body, 0.42, 110, 40, 0.3, 0.6)
      whump(body, 0.42, 280, 0.16, 0.6)
      body.noise({ decay: 0.45, gain: 0.9, filter: { type: 'lowpass', from: 5200, to: 160 } })
      wreckage(kit, 0, 1.7, 26, 0.65)
      // Sliding to a stop.
      kit.noise({ at: 0.2, attack: 0.1, hold: 0.5, decay: 1.4, gain: 0.3, filter: { type: 'bandpass', from: 2600, to: 900, q: 1 } })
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
  /** The ring is full: a furnace door falls open, and two blows from inside say that it is ready. */
  overdriveReady: {
    seconds: 1.8, peak: 0.98,
    build(kit) {
      const hall = kit.room(0.9, 0.4)
      latch(hall, 0, 2, 0.8)
      const body = hall.through(kit.drive(3))
      for (const [at, gain] of [[0.1, 0.7], [0.32, 1]]) {
        thud(body, at, 104, 36, 0.5, gain * 0.75)
        whump(body, at, 300, 0.2, gain * 1.3)
      }
      hall.noise({ at: 0.08, color: 'pink', attack: 0.3, decay: 1.1, gain: 0.7, filter: { type: 'lowpass', from: 260, via: 2400, to: 260 } })
      hall.noise({ at: 0.2, color: 'crackle', attack: 0.2, decay: 1, gain: 0.9, filter: { type: 'highpass', from: 1500 } })
      swell(hall, [NOTE.e2, NOTE.b2, NOTE.e3], 0.32, 1, 1700, 0.8)
    },
  },
  /** The world grinding down while the player catches fire. */
  overdriveOn: {
    seconds: 3, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(4))
      thud(body, 0, 150, 23, 1.9, 1)
      whump(body, 0, 330, 0.5, 1)
      body.noise({ attack: 0.003, decay: 0.9, gain: 0.8, filter: { type: 'lowpass', from: 9000, to: 110 } })
      crack(kit, 0, 2600, 1, 0.04)
      steel(kit, 0, 190, 0.5, 0.12)
      loseBreath(body, 0.3, 1.5)
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.g3, NOTE.b3], 0.05, 2.2, 3200, 0.7)
      kit.noise({ at: 0.05, color: 'crackle', attack: 0.05, decay: 1.6, gain: 1, filter: { type: 'highpass', from: 1400 } })
    },
  },
  /** And getting going again. */
  overdriveOff: { seconds: 1.4, peak: 0.56, build: getGoing },
  /** The same, after the furnace door has fallen shut with the fire still behind it. */
  overdriveSaved: {
    seconds: 1.4, peak: 0.76,
    build(kit) {
      latch(kit, 0, 2, 1.3)
      hiss(kit, 0.07, 0.4, 0.3)
      getGoing(kit)
    },
  },
  /** The door is kicked open once more, and the fire behind it catches at once. */
  overdriveAgain: {
    seconds: 1.9, peak: 0.6,
    build(kit) {
      const body = kit.through(kit.drive(3.4))
      latch(kit, 0, 2, 0.6)
      thud(body, 0.05, 132, 30, 0.9, 0.9)
      whump(body, 0.05, 340, 0.32, 1.1)
      body.noise({ at: 0.05, attack: 0.004, decay: 0.6, gain: 0.6, filter: { type: 'lowpass', from: 6500, to: 140 } })
      loseBreath(body, 0.4, 1)
      kit.noise({ at: 0.06, color: 'crackle', attack: 0.05, decay: 1.2, gain: 1, filter: { type: 'highpass', from: 1400 } })
    },
  },
  /** Somebody else's car leaving the road, very fast. */
  smash: {
    seconds: 2, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(3.8))
      thud(body, 0, 142, 30, 0.7, 1)
      whump(body, 0, 320, 0.3, 1.1)
      body.noise({ decay: 0.36, gain: 0.9, filter: { type: 'lowpass', from: 5200, to: 150 } })
      crack(kit, 0, 1800, 1.1, 0.07)
      steel(kit, 0, 150, 0.4, 0.16)
      wreckage(kit, 0.01, 0.9, 18, 0.6)
      swish(kit, 0.06, [500, 1700, 200], 1, 0.7)
    },
  },
  /** The camera racing back to the road after a takedown. Builds until time runs at full speed again. */
  rushBack: {
    seconds: 0.8, peak: 0.4,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.44, decay: 0.22, gain: 0.9, filter: { type: 'bandpass', from: 220, to: 2600, q: 0.8 } })
      kit.tone({ from: 44, to: 70, glide: 0.44, attack: 0.38, decay: 0.24, gain: 0.55 })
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
  /** Back in the saddle: the bike drops onto its wheels and catches. */
  respawn: {
    seconds: 1.1, peak: 0.58,
    build(kit) {
      const road = kit.room(0.4, 0.3)
      road.noise({ color: 'pink', attack: 0.3, decay: 0.5, gain: 1, filter: { type: 'bandpass', from: 240, to: 1700, q: 0.8 } })
      thud(road, 0.3, 112, 44, 0.32, 0.6)
      latch(road, 0.28, 1.4, 1.3)
    },
  },
  explosion: {
    seconds: 2.8, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(4))
      thud(body, 0, 105, 24, 1.3, 1)
      whump(body, 0, 290, 0.6, 1.2)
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
      whump(body, 0, 300, 0.28, 1.1)
      body.noise({ decay: 0.32, gain: 1, filter: { type: 'lowpass', from: 3600, to: 140 } })
      crack(kit, 0, 1500, 1.1, 0.08)
      steel(kit, 0, 130, 0.34, 0.18)
      wreckage(kit, 0.01, 1, 16, 0.6)
    },
  },
  /** A fuel tank letting go. The bang comes from the explosion, this is what follows it out. */
  tankBurst: {
    seconds: 1.8, peak: 0.6,
    build(kit) {
      kit.noise({ attack: 0.01, decay: 1.5, gain: 0.9, filter: { type: 'bandpass', from: 3600, to: 460, q: 0.7 } })
      steel(kit, 0, 105, 0.5, 0.2)
      thud(kit, 0, 150, 40, 0.5, 0.9)
      whump(kit, 0, 310, 0.3, 1)
    },
  },
  /** An empty steel drum hitting the road, then rolling. Every bounce lands on another side of it. */
  barrelRoll: {
    seconds: 1.3, peak: 0.86,
    build(kit) {
      const road = kit.room(0.35, 0.3)
      for (const [at, gain] of [[0, 1], [0.21, 0.62], [0.35, 0.5], [0.52, 0.36], [0.63, 0.3], [0.78, 0.2]]) {
        steel(road, at, kit.rng.range(105, 150), 0.17, gain * 0.2)
        crack(road, at, kit.rng.range(600, 1000), gain * 0.9, 0.028)
        whump(road, at, 270, 0.11, gain)
      }
      kit.noise({ at: 0.08, color: 'brown', attack: 0.1, hold: 0.5, decay: 0.55, gain: 0.7, filter: { type: 'bandpass', from: 230, q: 1 } })
      kit.noise({ at: 0.1, color: 'crackle', attack: 0.1, hold: 0.45, decay: 0.5, gain: 1, filter: { type: 'bandpass', from: 1300, q: 0.7 } })
    },
  },
  /** The same drum, sent back with a swing. */
  bat: {
    seconds: 1.2, peak: 0.95,
    build(kit) {
      const road = kit.room(0.5, 0.35)
      const body = road.through(kit.drive(3.2))
      thud(body, 0, 150, 44, 0.32, 0.85)
      whump(body, 0, 330, 0.18, 1.5)
      crack(road, 0, 1700, 1.1, 0.03)
      steel(road, 0, 165, 0.42, 0.24)
      swish(kit, 0.04, [260, 1250, 380], 0.55, 0.5)
    },
  },
  /** Forty tonnes of steel landing on the road. */
  gateSlam: {
    seconds: 3.4, peak: 1,
    build(kit) {
      const body = kit.through(kit.drive(4))
      thud(body, 0, 84, 22, 1.5, 1)
      whump(body, 0, 260, 0.5, 1.2)
      body.noise({ color: 'brown', decay: 1.1, gain: 1, filter: { type: 'lowpass', from: 900, to: 60 } })
      crack(kit, 0, 1100, 1.1, 0.09)
      kit.modes({ base: 62, ratios: SHEET, ring: 2.2, gain: 0.6 })
      steel(kit, 0, 118, 0.9, 0.14)
      thud(kit, 0.16, 70, 30, 0.5, 0.5)
      whump(kit, 0.16, 240, 0.2, 0.5)
      kit.noise({ at: 0.03, color: 'crackle', attack: 0.02, decay: 1.4, gain: 1, filter: { type: 'bandpass', from: 2200, q: 0.6 } })
    },
  },

  // The gates and their powers
  /** The three signs of a gate coming on: a switch falls for each of them, and the glass takes a moment to catch. */
  signsOn: {
    seconds: 1.7, peak: 0.6,
    build(kit) {
      const hall = kit.room(0.9, 0.4)
      for (const at of [0, 0.19, 0.38]) {
        latch(hall, at, 1.7, 1)
        for (const flicker of [0.07, 0.11, 0.18]) arc(hall, at + flicker, 0.05, 0.22)
      }
      hum(hall, 0.3, 0.7, 0.4)
    },
  },
  /** A new power locking into the bike, and the current running through both. */
  powerOn: {
    seconds: 2, peak: 0.95,
    build(kit) {
      const hall = kit.room(0.8, 0.4)
      const body = hall.through(kit.drive(3.2))
      thud(body, 0, 138, 32, 0.8, 1)
      whump(body, 0, 320, 0.3, 1.5)
      crack(hall, 0, 1700, 0.9, 0.03)
      steel(hall, 0, 210, 0.34, 0.18)
      latch(hall, 0.1, 2, 0.9)
      arc(hall, 0.04, 0.5, 0.35)
      swell(hall, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.b3], 0.02, 1.4, 2200, 0.8)
    },
  },
  /** A swing with a long arm: more air, and an edge on it. */
  swingReach: {
    seconds: 0.62, peak: 0.33,
    build(kit) {
      swish(kit, 0, [170, 900, 150], 0.56, 1)
      swish(kit, 0.05, [900, 3200, 700], 0.4, 0.5)
    },
  },
  /** A live wire finding the next one in line. */
  arc: { seconds: 0.7, peak: 0.8, build: (kit) => arc(kit.room(0.4, 0.35), 0, 0.36, 1) },
  /** A kick with steel at the end of it. */
  hitBoots: {
    seconds: 1.1, peak: 0.97,
    build(kit) {
      const road = kit.room(0.45, 0.35)
      const body = road.through(kit.drive(3.2))
      thud(body, 0, 134, 36, 0.4, 1)
      whump(body, 0, 300, 0.2, 1.5)
      body.noise({ decay: 0.16, gain: 0.8, filter: { type: 'bandpass', from: 700, to: 220, q: 0.7 } })
      crack(road, 0, 1500, 0.9, 0.04)
      steel(road, 0, 230, 0.2, 0.2)
      swish(kit, 0.05, [420, 1400, 220], 0.5, 0.5)
    },
  },
  /** A bike with a wall of air in front of it, meeting one without. */
  ram: {
    seconds: 1.4, peak: 0.8,
    build(kit) {
      const road = kit.room(0.5, 0.35)
      const body = road.through(kit.drive(3.6))
      thud(body, 0, 140, 32, 0.6, 1)
      whump(body, 0, 310, 0.28, 1.3)
      body.noise({ decay: 0.26, gain: 0.9, filter: { type: 'lowpass', from: 4200, to: 150 } })
      crack(road, 0, 1600, 1.1, 0.05)
      steel(road, 0, 170, 0.28, 0.18)
      wreckage(road, 0.02, 0.6, 9, 0.5)
      swish(kit, 0.03, [300, 1500, 180], 0.6, 0.6)
    },
  },
  /** The blades on a hub going through somebody's spokes. */
  spikes: {
    seconds: 0.7, peak: 0.86,
    build(kit) {
      const { rng } = kit
      const road = kit.room(0.3, 0.3)
      for (let i = 0; i < 7; i += 1) {
        const at = i * 0.034 + rng.range(0, 0.006)
        const level = 1 - i * 0.1
        crack(road, at, rng.range(1500, 2600), level, 0.014)
        steel(road, at, rng.range(300, 460), 0.06, level * 0.16)
        whump(road, at, 330, 0.05, level)
      }
      road.noise({ at: 0.01, attack: 0.01, decay: 0.34, gain: 0.5, filter: { type: 'bandpass', from: 3400, to: 1300, q: 1.2 } })
      thud(road, 0, 132, 50, 0.2, 0.7)
    },
  },
  /** A fuse burning down a little further. */
  fuse: {
    seconds: 0.7, peak: 0.34,
    build(kit) {
      whump(kit, 0.02, 360, 0.14, 0.7)
      kit.noise({ color: 'pink', attack: 0.04, decay: 0.42, gain: 0.7, filter: { type: 'bandpass', from: 700, via: 2600, to: 900, q: 0.8 } })
      kit.noise({ color: 'crackle', attack: 0.03, decay: 0.5, gain: 1.4, filter: { type: 'highpass', from: 1500 } })
    },
  },
  /** Something around the rider takes the blow and goes to pieces. Then the heart beats once, hard. */
  spared: {
    seconds: 2, peak: 1,
    build(kit) {
      const { rng } = kit
      const body = kit.through(kit.drive(3.4))
      thud(body, 0, 150, 34, 0.6, 1)
      whump(body, 0, 330, 0.26, 1.3)
      crack(kit, 0, 2200, 1, 0.05)
      for (let i = 0; i < 24; i += 1) {
        const t = i / 24
        kit.noise({ at: 0.01 + 0.6 * t ** 1.5 + rng.range(0, 0.02), attack: 0.0008, decay: rng.range(0.012, 0.05), gain: (1 - t * 0.8) * rng.range(0.3, 0.7), filter: { type: 'highpass', from: rng.range(2600, 5600) } })
      }
      swish(kit, 0.04, [500, 1900, 200], 0.8, 0.8)
      for (const [at, gain] of [[0.5, 1], [0.68, 0.8]]) {
        thud(body, at, 92, 40, 0.24, gain)
        whump(body, at, 290, 0.12, gain * 0.9)
      }
    },
  },
  /** One turn of the dynamo. */
  dynamo: {
    seconds: 0.5, peak: 0.64,
    build(kit) {
      hum(kit, 0, 0.16, 0.7)
      latch(kit, 0.13, 0.9, 1)
      whump(kit, 0.17, 290, 0.1, 0.8)
    },
  },
  /** A field getting hold of something, and pulling harder the closer it comes. */
  magnet: {
    seconds: 1.1, peak: 0.34,
    build(kit) {
      hum(kit, 0, 0.7, 0.8)
      for (let i = 0; i < 7; i += 1) whump(kit, i * 0.1, 260, 0.07, 0.25 + i * 0.14)
    },
  },

  // The road
  scrape: {
    seconds: 0.55, peak: 0.55,
    build(kit) {
      const grind = kit.through(kit.drive(2.6))
      grind.noise({ attack: 0.006, hold: 0.1, decay: 0.32, gain: 0.7, filter: { type: 'bandpass', from: 2500, to: 1500, q: 1.6 } })
      grind.noise({ color: 'crackle', attack: 0.004, hold: 0.12, decay: 0.3, gain: 2.2, filter: { type: 'bandpass', from: 5200, q: 0.9 } })
      steel(kit, 0, 300, 0.14, 0.1)
      thud(kit, 0, 150, 70, 0.12, 0.5)
      whump(kit, 0, 320, 0.1, 0.6)
    },
  },
  bump: {
    seconds: 0.6, peak: 0.84,
    build(kit) {
      const body = kit.room(0.3, 0.25).through(kit.drive(2.4))
      thud(body, 0, 132, 48, 0.24, 1)
      whump(body, 0, 280, 0.14, 1.1)
      body.noise({ decay: 0.1, gain: 0.7, filter: { type: 'lowpass', from: 900, to: 200 } })
      steel(kit, 0, 190, 0.14, 0.14)
      crack(kit, 0.012, 1500, 0.5)
    },
  },
  /** A driver leaning on it, already falling behind: it bends down, gets duller, and is gone. */
  horn: {
    seconds: 1.6, peak: 0.19,
    build(kit) {
      const cone = kit.room(1.1, 0.7).through(kit.filter('peaking', 900, 1, 6), kit.drive(1.8))
      for (const from of [277.18, NOTE.f4]) {
        for (const detune of [-5, 6]) {
          cone.tone({ type: 'sawtooth', from, to: from * 0.8, glide: 0.55, detune, attack: 0.03, hold: 0.36, decay: 0.7, gain: 0.2, filter: { type: 'lowpass', from: 2600, to: 420 } })
        }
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
  /** A car standing on its brakes. */
  skid: { seconds: 1.1, peak: 0.36, build: (kit) => skid(kit.room(0.8, 0.5), 0, 0.95, 0.8) },
  /** Two machines a hand apart: the air between them slams shut. */
  nearMiss: {
    seconds: 0.7, peak: 0.43,
    build(kit) {
      const air = kit.through(kit.drive(2))
      air.noise({ color: 'pink', attack: 0.05, decay: 0.36, gain: 1, filter: { type: 'bandpass', from: 1300, to: 170, q: 0.7 } })
      air.noise({ color: 'brown', attack: 0.045, decay: 0.45, gain: 1, filter: { type: 'lowpass', from: 420, to: 70 } })
      whump(air, 0.045, 260, 0.16, 0.9)
    },
  },
  leap: {
    seconds: 1.5, peak: 0.6,
    build(kit) {
      kit.noise({ color: 'pink', attack: 0.5, decay: 0.9, gain: 0.9, filter: { type: 'bandpass', from: 260, via: 1900, to: 420, q: 0.8 } })
      kit.tone({ from: 90, to: 34, glide: 1.1, attack: 0.05, decay: 1.3, gain: 0.8 })
    },
  },
  landLight: {
    seconds: 0.4, peak: 0.48,
    build(kit) {
      thud(kit, 0, 105, 46, 0.18, 0.7)
      whump(kit, 0, 260, 0.08, 1.2)
      kit.noise({ decay: 0.08, gain: 0.4, filter: { type: 'lowpass', from: 700, to: 160 } })
      // The drive chain slapping its guard.
      for (const at of [0.012, 0.034]) crack(kit, at, 1900, 0.2, 0.008)
    },
  },
  landHeavy: {
    seconds: 0.85, peak: 0.9,
    build(kit) {
      const body = kit.room(0.3, 0.25).through(kit.drive(2.6))
      thud(body, 0, 122, 34, 0.42, 1)
      whump(body, 0, 280, 0.18, 1.1)
      body.noise({ decay: 0.2, gain: 0.8, filter: { type: 'lowpass', from: 1500, to: 120 } })
      // Springs bottom out, then the tyres bite.
      steel(kit, 0.03, 260, 0.1, 0.1)
      skid(kit, 0.05, 0.2, 0.14)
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
    seconds: 1.5, peak: 0.62,
    build(kit) {
      const roar = kit.through(kit.drive(2.8))
      roar.noise({ color: 'pink', attack: 0.04, hold: 0.12, decay: 1, gain: 1, filter: { type: 'lowpass', from: 320, via: 3600, to: 500, q: 0.9 } })
      for (const from of [62, 63.3]) roar.tone({ type: 'sawtooth', from, to: from * 1.6, glide: 0.5, attack: 0.05, decay: 1, gain: 0.3, filter: { type: 'lowpass', from: 300, to: 1200 } })
      thud(roar, 0, 96, 34, 0.5, 0.9)
      whump(roar, 0, 300, 0.24, 1)
      kit.noise({ at: 0.06, color: 'crackle', attack: 0.06, decay: 0.9, gain: 0.8, filter: { type: 'highpass', from: 1400 } })
    },
  },
  /** A strip in the road throwing the bike forward: a coil lets go, and the air gets out of the way. */
  pad: {
    seconds: 1.1, peak: 0.66,
    build(kit) {
      const surge = kit.through(kit.drive(3))
      for (const [from, to] of [[55, 82], [56.3, 84], [82, 123]]) surge.tone({ type: 'sawtooth', from, to, glide: 0.28, attack: 0.012, hold: 0.06, decay: 0.6, gain: 0.34, filter: { type: 'lowpass', from: 420, via: 1900, to: 200 } })
      surge.noise({ color: 'pink', attack: 0.03, decay: 0.8, gain: 0.9, filter: { type: 'bandpass', from: 420, via: 2300, to: 360, q: 0.8 } })
      thud(surge, 0, 116, 38, 0.42, 1)
      whump(surge, 0, 330, 0.2, 1.1)
      crack(kit, 0, 1700, 0.6, 0.03)
    },
  },
  /** The nitro valve opening on nothing. */
  empty: {
    seconds: 0.34, peak: 0.42,
    build(kit) {
      latch(kit, 0, 0.8, 0.9)
      hiss(kit, 0.05, 0.16, 0.25)
    },
  },
  /** Unburnt fuel going off in the exhaust when the throttle shuts. Three shots, never evenly spaced. */
  backfire: {
    seconds: 0.6, peak: 0.33,
    build(kit) {
      const pipe = kit.room(0.35, 0.4).through(kit.drive(3.2))
      for (const [at, gain] of [[0, 1], [0.062, 0.5], [0.171, 0.8]]) {
        crack(pipe, at, 1500, gain, 0.02)
        pipe.noise({ at, attack: 0.0008, decay: 0.07, gain, filter: { type: 'lowpass', from: 3400, to: 240 } })
        whump(pipe, at, 300, 0.05, gain)
      }
    },
  },

  // Pickups and gadgets
  /** A full bottle locking in, and the valve letting go. */
  pickNitro: {
    seconds: 0.9, peak: 0.62,
    build(kit) {
      latch(kit, 0, 1.2, 1)
      hiss(kit, 0.07, 0.6, 0.4)
      thud(kit, 0.05, 110, 48, 0.24, 0.8)
      whump(kit, 0.07, 300, 0.2, 0.6)
    },
  },
  /** A plate going on: the ratchet runs, and the bolt bites. */
  pickRepair: {
    seconds: 0.95, peak: 0.96,
    build(kit) {
      for (let i = 0; i < 6; i += 1) {
        crack(kit, i * 0.045, 2000, 1, 0.007)
        steel(kit, i * 0.045, 640, 0.02, 0.08)
      }
      latch(kit, 0.32, 1.5, 2)
      steel(kit, 0.38, 210, 0.16, 0.16)
      thud(kit, 0.38, 110, 50, 0.2, 0.45)
    },
  },
  pickWeapon: {
    seconds: 1, peak: 0.86,
    build(kit) {
      kit.noise({ attack: 0.07, decay: 0.05, gain: 0.5, filter: { type: 'bandpass', from: 1700, to: 4200, q: 1.4 } })
      latch(kit, 0.06, 1, 1.5)
      steel(kit, 0.1, 430, 0.24, 0.24)
      thud(kit, 0.1, 130, 58, 0.16, 0.35)
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3], 0.09, 0.6, 1100, 0.18)
    },
  },
  /** A cell locking into the box, and the charge running in. */
  pickCell: {
    seconds: 1.1, peak: 0.6,
    build(kit) {
      latch(kit, 0, 1.3, 1)
      hum(kit, 0.06, 0.42, 0.8)
      thud(kit, 0.42, 88, 42, 0.34, 1)
      whump(kit, 0.42, 290, 0.14, 0.8)
    },
  },
  /** The box taking a charge off a wreck. Quiet, because there is a lot going on. */
  charge: {
    seconds: 0.85, peak: 0.5,
    build(kit) {
      hum(kit, 0, 0.36, 0.7)
      thud(kit, 0.3, 84, 42, 0.3, 0.8)
      whump(kit, 0.3, 270, 0.14, 1.3)
    },
  },
  /** The box is nearly empty. */
  chargeLow: {
    seconds: 1.3, peak: 0.5,
    build(kit) {
      for (const at of [0, 0.4, 0.8]) alarm(kit, at, 0.17, 0.4)
    },
  },
  /** The box running dry: a relay drops out, the hum dies, and one flat line is left. */
  powerDown: {
    seconds: 3.4, peak: 0.86,
    build(kit) {
      const hall = kit.room(1.4, 0.4)
      latch(hall, 0, 2, 1)
      thud(hall, 0.05, 90, 28, 1, 1)
      for (const [from, detune] of [[NOTE.e2, -7], [NOTE.e2, 8], [NOTE.b2, 0]]) {
        hall.tone({ type: 'sawtooth', from, to: from * 0.8, detune, glide: 1.4, attack: 0.02, hold: 0.3, decay: 1.2, gain: 0.32, filter: { type: 'lowpass', from: 1300, to: 90 } })
      }
      hall.tone({ at: 1, from: 880, attack: 0.03, hold: 1.4, decay: 0.7, gain: 0.13 })
    },
  },
  /** A weapon giving out: it cracks, tears, and the end of it hits the road. */
  snap: {
    seconds: 0.6, peak: 0.94,
    build(kit) {
      const road = kit.room(0.3, 0.3)
      crack(road, 0, 1900, 1, 0.03)
      crack(road, 0.035, 1200, 0.7, 0.05)
      whump(road, 0, 360, 0.08, 0.9)
      steel(road, 0, 440, 0.09, 0.16)
      steel(road, 0.15, 690, 0.07, 0.08)
    },
  },
  mineDrop: {
    seconds: 0.6, peak: 0.36,
    build(kit) {
      thud(kit, 0, 130, 64, 0.1, 0.8)
      steel(kit, 0, 280, 0.1, 0.16)
      latch(kit, 0.15, 1, 0.7)
      alarm(kit, 0.3, 0.05, 0.16)
    },
  },
  /** Something on the road ahead. Comes faster and faster. */
  mineBeep: {
    seconds: 0.14, peak: 0.36,
    build(kit) {
      alarm(kit, 0, 0.04, 0.4)
      crack(kit, 0, 1300, 0.5, 0.008)
    },
  },
  enraged: {
    seconds: 2.2, peak: 0.74,
    build(kit) {
      swell(kit, [NOTE.e2, NOTE.f2, NOTE.b2, NOTE.f3], 0.5, 1.4, 2800, 1)
      for (let i = 0; i < 9; i += 1) {
        const at = kit.rng.range(0, 1.1)
        kit.noise({ at, attack: 0.002, decay: kit.rng.range(0.03, 0.12), gain: 0.5, filter: { type: 'bandpass', from: kit.rng.range(1200, 4200), q: 1.5 } })
      }
      thud(kit, 0.45, 100, 30, 1.1, 0.9)
      whump(kit, 0.45, 290, 0.3, 0.9)
    },
  },
  heartbeat: {
    seconds: 0.5, peak: 0.62,
    build(kit) {
      const chest = kit.through(kit.drive(4), kit.filter('lowpass', 700))
      thud(chest, 0, 78, 42, 0.16, 1)
      thud(chest, 0.17, 68, 38, 0.2, 0.75)
    },
  },

  // Race signals
  /** One blow on a big drum. */
  count: {
    seconds: 0.7, peak: 0.76,
    build(kit) {
      const hall = kit.room(0.6, 0.35)
      const body = hall.through(kit.drive(2.6))
      thud(body, 0, 122, 48, 0.36, 0.75)
      whump(body, 0, 290, 0.14, 1.4)
      crack(hall, 0, 1400, 0.5, 0.012)
      steel(hall, 0, 330, 0.07, 0.07)
    },
  },
  /** The same drum, and everything else at once. */
  go: {
    seconds: 1.8, peak: 0.82,
    build(kit) {
      const hall = kit.room(1, 0.4)
      const body = hall.through(kit.drive(3.2))
      thud(body, 0, 140, 34, 0.7, 1)
      whump(body, 0, 330, 0.3, 1.5)
      crack(hall, 0, 1700, 0.9, 0.03)
      body.noise({ decay: 0.4, gain: 0.6, filter: { type: 'lowpass', from: 4200, to: 160 } })
      swell(hall, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.b3], 0.02, 1.2, 2400, 0.8)
    },
  },
  placeUp: {
    seconds: 0.6, peak: 0.58,
    build(kit) {
      whump(kit, 0, 340, 0.09, 1.1)
      swell(kit, [NOTE.e3, NOTE.b3], 0.02, 0.42, 1700, 0.8)
    },
  },
  placeDown: {
    seconds: 0.6, peak: 0.74,
    build(kit) {
      whump(kit, 0, 290, 0.14, 1.8)
      swell(kit, [NOTE.e2, NOTE.f2, NOTE.b2], 0.015, 0.4, 760, 0.5)
    },
  },
  stretch: {
    seconds: 2.6, peak: 0.6,
    build(kit) {
      swell(kit, [NOTE.e2 / 2, NOTE.e2, NOTE.b2, NOTE.e3], 0.12, 2.2, 900, 1)
      kit.noise({ attack: 0.02, decay: 1.6, gain: 0.12, filter: { type: 'highpass', from: 4200 } })
    },
  },
  /** More of them on the way. */
  waveIn: {
    seconds: 1.8, peak: 0.98,
    build(kit) {
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.f3], 0.06, 1.3, 2000, 1)
      const body = kit.through(kit.drive(2.6))
      for (const [at, gain] of [[0, 1], [0.21, 0.7], [0.31, 0.9]]) {
        thud(body, at, 124, 42, 0.3, gain * 0.8)
        whump(body, at, 290, 0.13, gain * 1.3)
      }
    },
  },
  /** The road is clear: one last blow, and everybody breathes out. */
  waveClear: {
    seconds: 1.9, peak: 0.7,
    build(kit) {
      const hall = kit.room(0.9, 0.4)
      thud(hall, 0, 92, 32, 0.8, 0.6)
      whump(hall, 0, 280, 0.24, 1.2)
      hall.noise({ color: 'pink', attack: 0.08, decay: 1.4, gain: 0.6, filter: { type: 'bandpass', from: 1300, to: 220, q: 0.7 } })
      swell(hall, [NOTE.e2, NOTE.b2, NOTE.e3, NOTE.b3], 0.14, 1.4, 1200, 0.6)
    },
  },
  firework: {
    seconds: 1.8, peak: 0.6,
    build(kit) {
      thud(kit, 0, 96, 34, 0.5, 1)
      whump(kit, 0, 270, 0.3, 0.9)
      kit.noise({ decay: 0.4, gain: 0.6, filter: { type: 'lowpass', from: 2600, to: 160 } })
      kit.noise({ at: 0.16, color: 'crackle', attack: 0.12, decay: 1.2, gain: 1.5, filter: { type: 'highpass', from: 2400 } })
    },
  },

  /** The photographer at the finish line: the shutter opens, the flash pops, the shutter closes. */
  shutter: {
    seconds: 0.4, peak: 0.46,
    build(kit) {
      crack(kit, 0, 2300, 1, 0.012)
      whump(kit, 0, 340, 0.04, 0.7)
      kit.noise({ at: 0.012, attack: 0.001, decay: 0.13, gain: 0.5, filter: { type: 'lowpass', from: 4600, to: 400 } })
      crack(kit, 0.085, 1700, 0.9, 0.016)
      whump(kit, 0.085, 280, 0.05, 0.7)
    },
  },
  /** Somebody opening the channel on the helmet radio. */
  radioOn: {
    seconds: 0.3, peak: 0.17,
    build(kit) {
      const speaker = kit.through(kit.filter('bandpass', 1500, 0.8), kit.drive(2))
      crack(speaker, 0, 1400, 1, 0.006)
      speaker.noise({ at: 0.012, attack: 0.003, hold: 0.1, decay: 0.08, gain: 0.5 })
    },
  },
  radioOff: {
    seconds: 0.24, peak: 0.1,
    build(kit) {
      const speaker = kit.through(kit.filter('bandpass', 1500, 0.8), kit.drive(2))
      speaker.noise({ attack: 0.002, hold: 0.05, decay: 0.03, gain: 0.5 })
      crack(speaker, 0.09, 1100, 1, 0.008)
    },
  },

  // Menus
  uiMove: {
    seconds: 0.09, peak: 0.34,
    build(kit) {
      crack(kit, 0, 1300, 0.7, 0.009)
      whump(kit, 0, 300, 0.028, 0.8)
    },
  },
  uiConfirm: {
    seconds: 0.55, peak: 0.68,
    build(kit) {
      const hall = kit.room(0.4, 0.3)
      latch(hall, 0, 1.2, 1.6)
      thud(hall, 0.045, 118, 50, 0.26, 0.5)
    },
  },
  uiBack: {
    seconds: 0.35, peak: 0.6,
    build(kit) {
      crack(kit, 0, 900, 0.5, 0.012)
      whump(kit, 0, 290, 0.09, 1.4)
      thud(kit, 0, 100, 48, 0.16, 0.4)
    },
  },
  /** The end of a paper ticket coming off, and the wind getting hold of the rest. */
  tear: {
    seconds: 1.2, peak: 0.6,
    build(kit) {
      const { rng } = kit
      const off = 0.15
      // One fibre after the other, until the last corner lets go.
      for (let i = 0; i < 20; i += 1) crack(kit, off * (i / 20) ** 0.8, rng.range(1100, 3800), rng.range(0.3, 1), rng.range(0.003, 0.009))
      kit.noise({ attack: 0.03, hold: off * 0.6, decay: 0.03, gain: 0.22, filter: { type: 'bandpass', from: 1900, to: 2700, q: 0.6 } })
      crack(kit, off, 1500, 1.2, 0.016)
      whump(kit, off, 330, 0.14, 1.2)
      thud(kit, off, 104, 40, 0.42, 0.7)
      // The rest claps in the wind on its way past.
      for (let i = 0; i < 6; i += 1) whump(kit, off + 0.09 + i * 0.062 + rng.range(0, 0.012), rng.range(360, 520), 0.03, 0.62 - i * 0.07)
      swish(kit, off - 0.04, [210, 900, 240], 0.86, 0.9)
    },
  },
  uiTick: { seconds: 0.05, peak: 0.2, build: (kit) => crack(kit, 0, 1900, 1, 0.01) },
  uiStamp: {
    seconds: 0.9, peak: 0.74,
    build(kit) {
      const body = kit.through(kit.drive(2.4))
      thud(body, 0, 150, 42, 0.36, 1)
      whump(body, 0, 310, 0.16, 1)
      body.noise({ decay: 0.12, gain: 0.7, filter: { type: 'lowpass', from: 2600, to: 200 } })
      swell(kit, [NOTE.e2, NOTE.b2, NOTE.e3], 0.01, 0.8, 1700, 0.6)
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

/** Every other engine on the road sinking to a part of its pitch. */
function loseBreath(kit: Kit, part: number, seconds: number): void {
  for (const from of [98, 101.5, 147]) {
    kit.tone({
      type: 'sawtooth', from, to: from * part, glide: seconds * 0.87, attack: 0.01, decay: seconds, gain: 0.28,
      filter: { type: 'lowpass', from: 1500, to: 120 },
    })
  }
}

/** The world getting its speed back. */
function getGoing(kit: Kit): void {
  const body = kit.through(kit.drive(2.6))
  body.noise({ color: 'pink', attack: 0.2, decay: 0.3, gain: 0.9, filter: { type: 'bandpass', from: 240, to: 2600, q: 0.8 } })
  for (const from of [55, 56.4, 82]) body.tone({ type: 'sawtooth', from, to: from * 1.5, glide: 0.3, attack: 0.19, decay: 0.5, gain: 0.3, filter: { type: 'lowpass', from: 260, to: 1300 } })
  thud(body, 0.2, 110, 40, 0.6, 0.9)
  whump(body, 0.2, 320, 0.2, 1)
  crack(kit, 0.2, 1900, 0.6, 0.04)
}

export type EffectName = keyof typeof RECIPES
export const EFFECTS: Record<EffectName, Recipe> = RECIPES
