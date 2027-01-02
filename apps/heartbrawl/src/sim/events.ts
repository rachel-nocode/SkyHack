import type { WeaponId } from './moves'
import type { PowerId } from './powers'
import type { AttackKind, Side } from './rider'
import type { StretchId } from './track'

/**
 * 'crash' is one of the gang running into another, 'fall' is not making it over a broken bridge, and 'gate' is a gate coming
 * down on them. 'shock' and 'ram' are powers of the player.
 */
export type KnockoutCause = 'strike' | 'kick' | 'barrier' | 'traffic' | 'mine' | 'barrel' | 'crash' | 'fall' | 'gate' | 'shock' | 'ram'
export type PickupKind = 'hammer' | 'chain' | 'repair' | 'nitro' | 'cell'
/** What put a charge in the box. */
export type ChargeSource = 'knockout' | 'tank' | 'cell' | 'wave' | 'dynamo'
/** What there are extra points for at a gate: the battery that is left, not a single wreck, and nobody who got away. */
export type GateBonus = 'charge' | 'clean' | 'everyone'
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
  | { type: 'overdriveReady' }
  /** Only a new one starts with a blast. One that was saved is lit without it. */
  | { type: 'overdrive'; on: true; blast: boolean }
  /** `left` is how much of it was saved, from 0 to 1. */
  | { type: 'overdrive'; on: false; left: number }
  | { type: 'smashed'; s: number; x: number; side: Side }
  | { type: 'pad' }
  | { type: 'boost' }
  | { type: 'empty' }
  | { type: 'pickup'; kind: PickupKind }
  | { type: 'weaponBroke' }
  | { type: 'mineDropped'; rider: number }
  | { type: 'barrelRolled'; rider: number }
  | { type: 'batted'; barrel: number; side: Side }
  | { type: 'blast'; s: number; x: number; hitPlayer: boolean }
  | { type: 'leaderEnraged'; rider: number }
  | { type: 'ramMissed'; rider: number }
  | { type: 'crunch'; rider: number; other: number; side: Side }
  | { type: 'tankBurst'; rider: number; tank: number; left: number }
  | { type: 'escaped'; rider: number }
  | { type: 'place'; place: number; gained: boolean }
  /** The player has passed the ghost of an earlier ride, or the other way round. */
  | { type: 'ghost'; ahead: boolean }
  | { type: 'wave'; number: number }
  | { type: 'joined'; rider: number }
  | { type: 'waveCleared'; number: number }
  | { type: 'charge'; amount: number; from: ChargeSource }
  | { type: 'chargeLow' }
  | { type: 'beat' }
  | { type: 'gateBonus'; bonus: GateBonus; score: number }
  | { type: 'gateShut' }
  /** The gate is in sight, and the signs over its three ways light up. */
  | { type: 'offer' }
  /** The player rode through this one on the way out of a gate. */
  | { type: 'power'; id: PowerId }
  /** Lightning, from the one who was hit to the next one. */
  | { type: 'arc'; from: number; to: number }
  /** Hurt by touching the player's bike. `hard` with a ram and nitro, or else by its spikes. */
  | { type: 'rammed'; rider: number; side: Side; hard: boolean }
  /** A crash that did not count. */
  | { type: 'spared'; side: Side }
  | { type: 'finish' }

export type RaceEventType = RaceEvent['type']
