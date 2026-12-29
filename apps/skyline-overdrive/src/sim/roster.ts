import type { WeaponId } from './moves'

export type RivalStyle = 'brawler' | 'flanker' | 'rammer' | 'bomber' | 'leader'

export interface RivalProfile {
  name: string
  style: RivalStyle
  weapon: WeaponId
  health: number
  /** Share of every shove this rival shrugs off. */
  weight: number
  /** Blocks light swings. A kick, a heavy swing or a counter gets through. */
  guards: boolean
  /** Seconds of warning before a swing lands. */
  tell: number
  /** Seconds between attacks. */
  rest: number
  damage: number
  bounty: number
  /** Where on the course the player should run into them. */
  meetAt: number
  /** After this point they break away, so the chance to knock them out is limited. */
  leaveAt: number
  /** Metres ahead of the group's meeting point. */
  spacing: number
  /** Bike paint, accent, suit. */
  colors: readonly [string, string, string]
}

/** Listed from last place to first. The player starts behind all of them. */
export const ROSTER: readonly RivalProfile[] = [
  {
    name: 'Moth', style: 'brawler', weapon: 'pipe', health: 50, weight: 0, guards: false, tell: 0.62, rest: 1.9, damage: 12,
    bounty: 800, meetAt: 190, leaveAt: 880, spacing: 0, colors: ['#e9e2d0', '#2f9e8f', '#4a4038'],
  },
  {
    name: 'Grit', style: 'brawler', weapon: 'pipe', health: 72, weight: 0, guards: false, tell: 0.58, rest: 1.7, damage: 14,
    bounty: 900, meetAt: 190, leaveAt: 880, spacing: 16, colors: ['#c8451f', '#f2b43c', '#33302e'],
  },
  {
    name: 'Salt', style: 'flanker', weapon: 'pipe', health: 84, weight: 0, guards: false, tell: 0.54, rest: 1.6, damage: 14,
    bounty: 1000, meetAt: 960, leaveAt: 1580, spacing: 0, colors: ['#f4f6f8', '#8fa3b8', '#cfd6dd'],
  },
  {
    name: 'Pepper', style: 'flanker', weapon: 'chain', health: 84, weight: 0, guards: false, tell: 0.56, rest: 1.8, damage: 14,
    bounty: 1000, meetAt: 960, leaveAt: 1580, spacing: 9, colors: ['#23262b', '#d8342c', '#1b1d21'],
  },
  {
    name: 'Anvil', style: 'rammer', weapon: 'hammer', health: 170, weight: 0.5, guards: false, tell: 0.7, rest: 1.8, damage: 26,
    bounty: 1800, meetAt: 1660, leaveAt: 2160, spacing: 0, colors: ['#5b6a3f', '#e8d15a', '#3c4231'],
  },
  {
    name: 'Flare', style: 'bomber', weapon: 'pipe', health: 92, weight: 0, guards: false, tell: 0.52, rest: 1.3, damage: 14,
    bounty: 1500, meetAt: 2230, leaveAt: 3150, spacing: 22, colors: ['#ff6a1f', '#fff0c2', '#5a2413'],
  },
  {
    name: 'Vesper', style: 'leader', weapon: 'blade', health: 250, weight: 0.25, guards: true, tell: 0.42, rest: 1.1, damage: 18,
    bounty: 4000, meetAt: 3260, leaveAt: Infinity, spacing: 0, colors: ['#2a1650', '#ff4f9a', '#17102b'],
  },
]

export const FIELD_SIZE = ROSTER.length + 1

export const PLAYER_COLORS = ['#f5f7fa', '#ff5a36', '#1d2636'] as const
