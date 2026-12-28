import type { Livery } from './livery'
import type { BodyShape } from './body-model'
import { PLAYER_COLORS, ROSTER } from '../sim/roster'

/** How each racer looks. Names, colours and abilities come from the race rules. */
export interface Look {
  livery: Livery
  shape: BodyShape
  /** Loose cloth that streams behind the rider. */
  streamers: 0 | 1 | 2
}

const PLAYER: Look = {
  livery: {
    number: '9', name: 'NINE', pattern: 'slash', paint: PLAYER_COLORS[0], accent: PLAYER_COLORS[1], ink: '#1d2636', suit: PLAYER_COLORS[2],
  },
  shape: { crest: 'none', bulk: 1.06 },
  streamers: 1,
}

const RIVALS: Record<string, { number: string; pattern: Livery['pattern']; ink: string; shape: BodyShape; streamers?: 0 | 1 | 2 }> = {
  Moth: { number: '88', pattern: 'fade', ink: '#2b2520', shape: { crest: 'antennae', bulk: 0.96 } },
  Grit: { number: '13', pattern: 'flame', ink: '#fff6e0', shape: { crest: 'spikes', bulk: 1.08 } },
  Salt: { number: '4', pattern: 'split', ink: '#23262b', shape: { crest: 'tail', bulk: 0.98 } },
  Pepper: { number: '5', pattern: 'web', ink: '#f2f2f2', shape: { crest: 'tail', bulk: 0.98 } },
  Anvil: { number: '50', pattern: 'hazard', ink: '#15180f', shape: { crest: 'block', bulk: 1.38 } },
  Flare: { number: '71', pattern: 'chequer', ink: '#3a1206', shape: { crest: 'fins', bulk: 1 } },
  Vesper: { number: '1', pattern: 'bolt', ink: '#ffd3e6', shape: { crest: 'horns', bulk: 1.04 }, streamers: 2 },
}

/** Looks by rider id: the player first, then the rivals in roster order. */
export const CAST: readonly Look[] = [
  PLAYER,
  ...ROSTER.map(({ name, colors: [paint, accent, suit] }): Look => {
    const { number, pattern, ink, shape, streamers = 0 } = RIVALS[name]
    return { livery: { number, name: name.toUpperCase(), pattern, paint, accent, ink, suit }, shape, streamers }
  }),
]
