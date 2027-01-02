/** Every swing in the game is one of these. Times are seconds, distances metres. */
export interface Move {
  windup: number
  active: number
  recover: number
  /** How far to the side it connects. */
  reach: number
  /** How far ahead or behind it connects. */
  depth: number
  damage: number
  /** Sideways speed given to whoever gets hit. */
  shove: number
  heavy: boolean
  bothSides?: boolean
}

export type WeaponId = 'pipe' | 'hammer' | 'chain' | 'blade'

export interface Weapon {
  name: string
  /** Swings chain through this list. */
  moves: readonly Move[]
  /** How many hits it lasts. Infinity for the pipe you start with. */
  uses: number
}

const swing = (over: Partial<Move>): Move => ({
  windup: 0.08, active: 0.12, recover: 0.16, reach: 2.7, depth: 2.9,
  damage: 18, shove: 3.5, heavy: false, ...over,
})

export const WEAPONS: Record<WeaponId, Weapon> = {
  pipe: {
    name: 'Pipe',
    uses: Infinity,
    moves: [
      swing({}),
      swing({}),
      swing({ windup: 0.14, recover: 0.26, damage: 32, shove: 8, heavy: true }),
    ],
  },
  hammer: {
    name: 'Sledge',
    uses: 4,
    moves: [swing({ windup: 0.2, active: 0.14, recover: 0.3, damage: 60, shove: 13, heavy: true })],
  },
  chain: {
    name: 'Chain',
    uses: 6,
    moves: [swing({ windup: 0.12, active: 0.2, recover: 0.2, reach: 4.6, depth: 4, damage: 26, shove: 5, bothSides: true })],
  },
  blade: {
    name: 'Arc blade',
    uses: Infinity,
    moves: [
      swing({ damage: 16, shove: 3 }),
      swing({ damage: 20, shove: 6, heavy: true }),
    ],
  },
}

export const KICK: Move = {
  windup: 0.07, active: 0.12, recover: 0.24, reach: 2.4, depth: 2.4, damage: 10, shove: 15, heavy: false,
}

export const RAM: Move = {
  windup: 0.62, active: 0.45, recover: 0.5, reach: 1.5, depth: 2.6, damage: 22, shove: 11, heavy: true,
}

/** A car or a truck swinging across the road. It keeps going until it meets something, or the barrier. */
export const SWIPE: Move = {
  windup: 0.85, active: 0.85, recover: 0.45, reach: 1.45, depth: 2.3, damage: 26, shove: 14, heavy: true,
}

export function moveLength(move: Move): number {
  return move.windup + move.active + move.recover
}
