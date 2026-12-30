import type { StretchId } from '../sim/track'
import type { DrumName } from './drums'

/**
 * The soundtrack, written out. One tempo and one family of notes all the way through, so any
 * section can cut into any other and every tuned sound effect fits on top.
 */
export const TEMPO = 146
export const STEPS_PER_BAR = 16

/** Every stretch of road has a part of the song with the same name. */
export type SectionId = 'title' | 'grid' | StretchId | 'boss' | 'overdrive' | 'finish' | 'results' | 'lost' | 'home'

export interface Chord {
  bass: number
  notes: readonly number[]
}

export interface LeadNote {
  note: number
  steps: number
}

/** Drum rows are one character per sixteenth note: X loud, x normal, . quiet, - nothing. */
type Rows = Partial<Record<DrumName, string>>

export interface Section {
  /** One chord per bar. */
  chords: readonly Chord[]
  drums: Rows
  /** Joins in when a rival is alongside. */
  fightDrums?: Rows
  /** 0 is the root, 7 a fifth up, o an octave up, = holds, - rests. */
  bass: string
  /** Muted guitar chops, same notation as the drums. */
  chug?: string
  /** True when the guitar plays all the time, not only in fights. */
  heavy?: boolean
  /** Numbers pick notes of the chord, from the bottom. */
  arp?: string
  arpOctave?: number
  lead?: readonly LeadNote[][]
  /** Bars to wait before the tune comes in. */
  leadFrom?: number
  pad: number
  /** How open the chords and bass sound. */
  open: number
  arpLevel?: number
}

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** "F#4" to a note number. */
function note(name: string): number {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name)!
  return SEMITONES[letter] + (sharp ? 1 : 0) + (Number(octave) + 1) * 12
}

const chord = (bass: string, notes: string): Chord => ({ bass: note(bass), notes: notes.split(' ').map(note) })

/** "E5:6 B4:6 | D5:4" to bars of notes, with lengths in sixteenths. A dash is a rest. */
function tune(text: string): LeadNote[][] {
  return text.split('|').map((bar) =>
    bar.trim().split(/\s+/).map((token) => {
      const [name, steps] = token.split(':')
      return { note: name === '-' ? 0 : note(name), steps: Number(steps) }
    }),
  )
}

const EM = chord('E1', 'G3 B3 D4 F#4')
const C = chord('C2', 'G3 C4 D4 E4')
const G = chord('G1', 'G3 B3 D4 A4')
const D = chord('D2', 'F#3 A3 D4 E4')
const AM = chord('A1', 'G3 C4 E4 B4')
const BM = chord('B1', 'F#3 A3 D4 E4')
const A = chord('A1', 'A3 C#4 E4 B4')
const LOW_EM = chord('E1', 'E3 G3 B3 E4')
const LOW_F = chord('F1', 'F3 A3 C4 E4')
const LOW_G = chord('G1', 'G3 B3 D4 G4')

const FLOOR = 'X---x---X---x---'
const BACKBEAT = '----X-------X---'

export const SONG: Record<SectionId, Section> = {
  title: {
    chords: [EM, C, G, D],
    drums: { kick: '.-------.-------' },
    bass: '0===============',
    arp: '0-1-2-3-2-1-2-3-',
    arpLevel: 0.7,
    pad: 1, open: 760,
  },
  grid: {
    chords: [LOW_EM],
    drums: { tom: 'x---x---x---x---', kick: 'x---------------' },
    bass: '0-0-0-0-0-0-0-0-',
    pad: 0.7, open: 620,
  },
  golden: {
    chords: [EM, C, G, D, EM, C, AM, BM],
    drums: { kick: FLOOR, snare: BACKBEAT, clap: BACKBEAT, hat: '--x---x---x---x-', openHat: '--------------x-' },
    fightDrums: { hat: 'x.x.x.x.x.x.x.x.' },
    bass: '0-0o0-0o0-0o0-0o',
    chug: 'x-xx-xx-x-xx-xx-',
    arp: '0213021302130231',
    lead: tune(`
      E5:6 B4:6 D5:4 | E5:6 G5:6 F#5:4 | D5:6 B4:6 D5:4 | F#5:8 A5:4 F#5:4 |
      G5:6 F#5:6 E5:4 | G5:6 B5:6 A5:4 | E5:6 C5:6 E5:4 | F#5:6 D5:2 F#5:8`),
    leadFrom: 4,
    pad: 0.9, open: 2300,
  },
  atrium: {
    chords: [AM, BM, C, D],
    drums: { kick: 'X-------x-------', tom: '--------------xx', clap: '------------x---', hat: '----x-------x---' },
    fightDrums: { kick: FLOOR, snare: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.' },
    bass: '0======-0===7===',
    chug: 'x-xx-xx-x-xx-xx-',
    arp: '0123321001233210',
    arpOctave: 1, arpLevel: 1.15,
    pad: 1.1, open: 1500,
  },
  thunderhead: {
    chords: [LOW_EM, LOW_F, LOW_EM, LOW_G],
    drums: { kick: 'X--x--x---x-----', snare: '--------X-------', hat: 'x---x---x---x---', tom: '------------x-xx' },
    fightDrums: { kick: 'X-xx--x---xx--x-', hat: 'x.x.x.x.x.x.x.x.' },
    bass: '0===0=0=--0=0=0=',
    chug: 'X-xx-xx-X-xx-x--',
    heavy: true,
    lead: tune('E4:4 G4:4 B4:8 | C5:8 A4:8 | B4:4 G4:4 E4:8 | D5:6 B4:6 A4:4'),
    leadFrom: 4,
    pad: 0.8, open: 900,
  },
  afterdark: {
    chords: [EM, G, D, A, EM, G, C, D],
    drums: { kick: FLOOR, snare: BACKBEAT, clap: BACKBEAT, hat: 'x-x.x-x.x-x.x-x.', openHat: '--x---x---x---x-' },
    fightDrums: { hat: 'x.xxx.xxx.xxx.xx' },
    bass: '-00o-00o-00o-00o',
    chug: 'x--x--x-x--x--x-',
    arp: '0123210301232103',
    arpOctave: 1,
    lead: tune(`
      B5:6 A5:6 G5:4 | B5:6 D6:6 B5:4 | A5:6 F#5:6 D5:4 | E5:6 A5:6 C#6:4 |
      B5:6 G5:6 E5:4 | G5:6 B5:6 D6:4 | E6:8 D6:4 B5:4 | A5:6 F#5:6 A5:4`),
    pad: 0.9, open: 2700,
  },
  /** Stamped out by machines. */
  rustworks: {
    chords: [LOW_EM, LOW_EM, LOW_G, LOW_F],
    drums: { kick: 'X---X---X---X-x-', anvil: '----X--x----X---', tom: '----------x---xx', hat: 'x-.-x-.-x-.-x-.-' },
    fightDrums: { snare: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.' },
    bass: '0-00--0-0-00--07',
    chug: 'X--x--X-X--x--x-',
    heavy: true,
    lead: tune('E4:6 G4:6 F4:4 | E4:12 B3:4 | D5:6 B4:6 G4:4 | A4:8 C5:4 B4:4'),
    leadFrom: 4,
    pad: 0.7, open: 1100,
  },
  foundry: {
    chords: [AM, LOW_F],
    drums: { kick: 'X-------------x-', anvil: '----x-------x-x-', tom: '--x-----x-x-----' },
    fightDrums: { kick: FLOOR, snare: BACKBEAT },
    bass: '0=======0=====7=',
    chug: 'x-xx-xx-x-xx-xx-',
    arp: '0-1-2-1-3-1-2-1-',
    arpLevel: 0.9,
    pad: 1.1, open: 1000,
  },
  neon: {
    chords: [EM, EM, C, D, AM, AM, C, BM],
    drums: { kick: 'X-----x-X-x-----', snare: BACKBEAT, clap: '----X-------X--x', hat: 'x.x.x.x.x.x.x.x.', openHat: '------x-------x-' },
    fightDrums: { kick: FLOOR, hat: 'x.xxx.xxx.xxx.xx' },
    bass: '0-0-o-00-0o-0-7o',
    chug: 'x--x--x---x--x--',
    arp: '0321032103210321',
    arpOctave: 1, arpLevel: 1.1,
    lead: tune(`
      B5:3 A5:3 G5:2 E5:8 | G5:3 A5:3 B5:2 D6:8 | E6:6 D6:6 B5:4 | A5:8 F#5:8 |
      C6:3 B5:3 A5:2 E5:8 | E5:4 G5:4 A5:4 C6:4 | B5:6 G5:6 E5:4 | F#5:8 D5:8`),
    leadFrom: 4,
    pad: 0.9, open: 2900,
  },
  /** Nearly there. The same band, with the sun on it. */
  dawn: {
    chords: [C, G, D, EM, C, G, BM, D],
    drums: { kick: FLOOR, snare: '----X--x-x--X---', clap: BACKBEAT, openHat: '--x---x---x---x-', tom: '--------------xx' },
    fightDrums: { hat: 'x.xxx.xxx.xxx.xx' },
    bass: '0-000-000-000-0o',
    chug: 'X-xx-xx-X-xx-xx-',
    arp: '0123210301232103',
    arpOctave: 1,
    lead: tune(`
      G5:6 E5:6 G5:4 | B5:12 A5:4 | A5:6 F#5:6 D5:4 | E5:16 |
      G5:6 E5:6 C6:4 | B5:12 D6:4 | F#5:6 A5:6 B5:4 | A5:16`),
    pad: 1.1, open: 2800,
  },
  boss: {
    chords: [LOW_EM, C, AM, BM],
    drums: { kick: 'X--xx--xX--xx-xx', snare: BACKBEAT, clap: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.', openHat: '--x---x---x---x-' },
    fightDrums: { tom: '------x-------xx' },
    bass: '0-000-000-000-0o',
    chug: 'X-xx-xx-X-xx-xx-',
    heavy: true,
    arp: '0303131303032323',
    arpOctave: 1,
    lead: tune('E5:3 G5:3 B5:6 A5:4 | G5:3 E5:3 G5:6 C6:4 | B5:3 A5:3 E5:6 G5:4 | F#5:6 A5:6 D6:4'),
    leadFrom: 2,
    pad: 0.8, open: 2300,
  },
  finish: {
    chords: [C, D, chord('E1', 'G#3 B3 E4 F#4'), chord('E1', 'G#3 B3 E4 B4')],
    drums: { kick: FLOOR, snare: BACKBEAT, clap: BACKBEAT, openHat: '--x---x---x---x-', cymbal: 'X---------------' },
    bass: '0-0o0-0o0-0o0-0o',
    arp: '0123012301230123',
    arpOctave: 1,
    lead: tune('G5:4 E5:4 G5:4 C6:4 | A5:4 F#5:4 A5:4 D6:4 | B5:4 E6:4 G#6:8 | E6:16'),
    pad: 1.1, open: 3200,
  },
  /** Half the speed and twice the weight. It has to last exactly as long as the real thing. */
  overdrive: {
    chords: [LOW_EM, C, LOW_G, BM],
    drums: {
      kick: 'X-----X-X-------', snare: '--------X-------', clap: '--------X-------', anvil: '--------x-------',
      tom: 'x-----x-x-----xx', hat: 'x---x---x---x---',
    },
    fightDrums: { kick: 'X--x--X-X--x--x-', hat: 'x.x.x.x.x.x.x.x.' },
    bass: '0=====0=o=====7=',
    chug: 'X-----X-X---X-X-',
    heavy: true,
    arp: '0123321001233210',
    arpOctave: 1, arpLevel: 1.1,
    lead: tune('B5:6 G5:6 E5:4 | G5:6 E5:6 C6:4 | B5:6 D6:6 B5:4 | F#5:4 A5:4 B5:4 D6:4'),
    pad: 1.2, open: 3100,
  },
  lost: {
    chords: [LOW_EM, LOW_F],
    drums: {},
    bass: '0===============',
    pad: 0.9, open: 420,
  },
  home: {
    chords: [G, D, EM, C, G, D, C, C],
    drums: { kick: 'x---x---x---x---', clap: '----x-------x---', hat: '--.---.---.---.-' },
    bass: '0---0---0---0-7-',
    arp: '0-1-2-3-2-1-2-1-',
    arpLevel: 0.8,
    lead: tune('D5:8 B4:8 | A4:12 D5:4 | B4:8 G4:8 | E5:16 | D5:8 G5:8 | F#5:12 D5:4 | E5:8 G5:8 | G5:16'),
    leadFrom: 8,
    pad: 1.2, open: 1500,
  },
  results: {
    chords: [chord('C#2', 'E3 G#3 B3 D#4'), chord('A1', 'E3 A3 B3 C#4'), chord('E1', 'E3 G#3 B3 F#4'), chord('B1', 'D#3 F#3 B3 C#4')],
    drums: { kick: 'x---x---x---x---', clap: '----x-------x---', hat: '--.---.---.---.-' },
    bass: '0--0--0-0--0--0-',
    arp: '0-2-1-3-0-2-1-3-',
    arpLevel: 0.8,
    pad: 1, open: 1300,
  },
}
