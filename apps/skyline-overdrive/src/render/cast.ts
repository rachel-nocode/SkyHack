import { PLAYER_COLORS, type Fighter } from '../sim/roster'
import type { Livery } from './livery'
import type { BodyShape } from './rider-model'

/** How someone on a bike looks. */
export interface Look {
  livery: Livery
  shape: BodyShape
  /** Loose cloth that streams behind the rider. */
  streamers: 0 | 1 | 2
}

type Marks = Pick<Livery, 'number' | 'pattern' | 'ink' | 'sponsor'> & { shape: BodyShape; streamers?: Look['streamers'] }

export const PLAYER_LOOK: Look = {
  livery: {
    number: '9', name: 'NINE', pattern: 'slash', paint: PLAYER_COLORS[0], accent: PLAYER_COLORS[1], ink: '#1d2636', suit: PLAYER_COLORS[2],
    sponsor: 'GRAVITY',
  },
  shape: { crest: 'none', bulk: 1.06 },
  streamers: 1,
}

/** Whoever is waiting at the end of the road. */
export const WREN_LOOK: Look = {
  livery: { number: '', name: 'WREN', pattern: 'fade', paint: '#ff8fb0', accent: '#ffd3df', ink: '#3a2430', suit: '#ece6dd', sponsor: 'GRAVITY' },
  shape: { crest: 'tail', bulk: 0.9 },
  streamers: 0,
}

/** By name. The first seven have a name of their own, the rest are types that turn up in numbers. */
const MARKS: Record<string, Marks> = {
  Moth: { number: '88', pattern: 'fade', ink: '#2b2520', sponsor: 'MOTH & SONS', shape: { crest: 'antennae', bulk: 0.96 } },
  Grit: { number: '13', pattern: 'flame', ink: '#fff6e0', sponsor: 'BIG SLEDGE', shape: { crest: 'spikes', bulk: 1.08 } },
  Salt: { number: '4', pattern: 'split', ink: '#23262b', sponsor: 'SLEEP HIGH', shape: { crest: 'tail', bulk: 0.98 } },
  Pepper: { number: '5', pattern: 'web', ink: '#f2f2f2', sponsor: '99.9 STATIC', shape: { crest: 'tail', bulk: 0.98 } },
  Anvil: { number: '50', pattern: 'hazard', ink: '#15180f', sponsor: 'BIG SLEDGE', shape: { crest: 'block', bulk: 1.38 } },
  Flare: { number: '71', pattern: 'chequer', ink: '#3a1206', sponsor: 'LONG NOODLE', shape: { crest: 'fins', bulk: 1 } },
  Vesper: { number: '1', pattern: 'bolt', ink: '#ffd3e6', sponsor: '99.9 STATIC', shape: { crest: 'horns', bulk: 1.04 }, streamers: 2 },
  Runner: { number: '6', pattern: 'slash', ink: '#f6e6c4', sponsor: 'BIG SLEDGE', shape: { crest: 'none', bulk: 0.98 } },
  Bruiser: { number: '31', pattern: 'split', ink: '#1c1512', sponsor: 'BIG SLEDGE', shape: { crest: 'spikes', bulk: 1.22 } },
  Bomber: { number: '3', pattern: 'hazard', ink: '#fff6cf', sponsor: 'LONG NOODLE', shape: { crest: 'fins', bulk: 0.98 } },
  Link: { number: '17', pattern: 'web', ink: '#f1f4f6', sponsor: '99.9 STATIC', shape: { crest: 'tail', bulk: 1.06 } },
  Maul: { number: '40', pattern: 'flame', ink: '#2b1608', sponsor: 'BIG SLEDGE', shape: { crest: 'block', bulk: 1.32 } },
  Razor: { number: '0', pattern: 'bolt', ink: '#d8fffa', sponsor: '99.9 STATIC', shape: { crest: 'horns', bulk: 1 } },
}

/** Names, colours and abilities come from the race rules. This adds the rest. */
export function lookOf({ name, colors: [paint, accent, suit] }: Fighter): Look {
  const { shape, streamers = 0, ...marks } = MARKS[name]
  return { livery: { ...marks, name: name.toUpperCase(), paint, accent, suit }, shape, streamers }
}
