import type { WeaponId } from './moves'
import type { AttackKind, Side } from './rider'
import type { StretchId } from './track'

export type KnockoutCause = 'strike' | 'kick' | 'barrier' | 'traffic' | 'mine'
export type PickupKind = 'hammer' | 'chain' | 'repair' | 'nitro'
export type Phase = 'grid' | 'racing' | 'finished'

/** Things that happened this step. Graphics, sound and the HUD all listen to this one list. */
export type RaceEvent =
  | { type: 'count'; value: number }
  | { type: 'go' }
  | { type: 'stretch'; id: StretchId; name: string }
  | { type: 'swing'; rider: number; kind: AttackKind; weapon: WeaponId; side: Side }
  | { type: 'tell'; rider: number; kind: AttackKind }
  | { type: 'hit'; attacker: number; victim: number; kind: AttackKind; side: Side; damage: number; heavy: boolean; counter: boolean }
  | { type: 'blocked'; rider: number; side: Side }
  | { type: 'knockout'; rider: number; cause: KnockoutCause; side: Side; overEdge: boolean; score: number }
  | { type: 'wreck'; cause: KnockoutCause; side: Side }
  | { type: 'respawn' }
  | { type: 'scrape'; rider: number; side: Side; force: number }
  | { type: 'bump'; rider: number; vehicle: number; side: Side }
  | { type: 'nearMiss'; score: number }
  | { type: 'jump'; rider: number }
  | { type: 'land'; rider: number; force: number; airTime: number }
  | { type: 'leap' }
  | { type: 'pad' }
  | { type: 'boost' }
  | { type: 'empty' }
  | { type: 'pickup'; kind: PickupKind }
  | { type: 'weaponBroke' }
  | { type: 'mineDropped'; rider: number }
  | { type: 'blast'; s: number; x: number; hitPlayer: boolean }
  | { type: 'leaderEnraged' }
  | { type: 'ramMissed'; rider: number }
  | { type: 'escaped'; rider: number }
  | { type: 'place'; place: number; gained: boolean }
  | { type: 'finish'; place: number }

export type RaceEventType = RaceEvent['type']
