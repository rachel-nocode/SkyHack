import { BODIES, isHeavy } from './bodies'
import { RAM, SWIPE, WEAPONS, type Move } from './moves'
import { createRider, type Rider, type Side } from './rider'
import type { Fighter, Meeting } from './roster'

/**
 * lead:    riding ahead, timed so the player reaches them at the right place on the course
 * fight:   alongside the player
 * escape:  the player took too long, sprinting away. Nitro can still catch them
 * chase:   the player got past, trying to get back
 * dropped: gave up
 */
export type RivalMode = 'lead' | 'fight' | 'escape' | 'chase' | 'dropped'

/** The only place a rig can be hurt. */
export interface Tank {
  /** Metres ahead of the middle. */
  s: number
  side: Side
  health: number
}

export interface Rival extends Rider {
  profile: Fighter
  meeting: Meeting
  moves: readonly Move[]
  mode: RivalMode
  modeTime: number
  side: Side
  cooldown: number
  mineTimer: number
  staggerFor: number
  enraged: boolean
  tanks: Tank[]
}

/** Where a rig keeps its fuel, on both sides. */
const TANKS: readonly number[] = [2.6, -3.2]

function movesOf({ style, weapon, ride = 'bike' }: Fighter): readonly Move[] {
  if (isHeavy(BODIES[ride])) return [SWIPE]
  return style === 'rammer' ? [RAM] : WEAPONS[weapon].moves
}

export function createRival(id: number, profile: Fighter, meeting: Meeting): Rival {
  const { health, weapon, weight, style, tell, damage, ride = 'bike' } = profile
  const sides: readonly Side[] = [-1, 1]
  const tanks = style === 'warlord' ? sides.flatMap((side) => TANKS.map((s) => ({ s, side, health: health / 4 }))) : []
  return {
    ...createRider(id, health, weapon, weight, BODIES[ride]),
    profile,
    meeting,
    moves: movesOf(profile).map((move) => ({ ...move, windup: tell, damage })),
    mode: 'lead',
    modeTime: 0,
    side: id % 2 === 0 ? 1 : -1,
    cooldown: 0.6,
    mineTimer: 1,
    staggerFor: 0,
    enraged: false,
    tanks,
  }
}

export function setMode(rival: Rival, mode: RivalMode): void {
  rival.mode = mode
  rival.modeTime = 0
}
