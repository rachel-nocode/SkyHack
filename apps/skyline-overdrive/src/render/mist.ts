import type { Goal } from '../sim/goal'
import { clamp01, smoothstep } from '../sim/math'
import type { Race } from '../sim/race'

/** The cloud that lies across the road wherever one area leads straight into the next. */
export interface Mist {
  /** From 0 for clear air to 1 for nothing but cloud. */
  depth: number
  /** How much of its colour comes from the weather behind the gate, from 0 to 1. */
  turn: number
}

export const CLEAR: Mist = { depth: 0, turn: 0 }

/** Metres from the gate where it begins, and where there is nothing else left to see. The first fighters are always in plain sight. */
const CLOSES = { from: -230, to: 85 } as const
const TURNS = { from: -170, to: 30 } as const
/** Metres it takes to ride out of it on the other side. */
const OPENS = 85

/** From here on the cloud closes so fast that nobody could tell one road from another. */
const SWALLOWS = 60

/** How deep in the cloud the player is. */
export function mistAround({ goal, player: { s }, track, flyingStart }: Race): Mist {
  if (goal.kind !== 'delivery') return CLEAR
  const past = s - track.course.length
  const ahead = goal.arrival ? 0 : clamp01((past - CLOSES.from) / (CLOSES.to - CLOSES.from))
  const behind = flyingStart ? clamp01(1 - (s - track.start - 15) / OPENS) : 0
  // Thin for a long time, and then all at once.
  return { depth: Math.max(ahead ** 6, behind ** 3), turn: goal.arrival ? 0 : smoothstep(TURNS.from, TURNS.to, past) }
}

/** True once the cloud behind a gate has as good as swallowed the player. */
export const swallowed = ({ goal, player, track, phase }: Race): boolean => {
  const { ridesOn }: Goal = goal
  return phase === 'finished' && ridesOn === true && player.s > track.course.length + SWALLOWS
}
