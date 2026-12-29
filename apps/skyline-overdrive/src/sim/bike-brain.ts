import { BIKE } from './bodies'
import { clamp } from './math'
import type { Race } from './race'
import { isWindingUp, type Drive } from './rider'
import type { Rival } from './rival'
import { CLOSE_GAP, hold } from './steering'

/** Out of reach, waiting for a turn. */
export const HOVER_GAP = 3.1
const RAM_GAP = 4.3

/** Trades blows side by side. */
export function duel(rival: Rival, race: Race): Drive {
  if (rival.attack) {
    // Committed to the swing: it can follow the player a little, so a sharp swerve dodges it.
    const drive = hold(rival, race, CLOSE_GAP, 0)
    const reach = isWindingUp(rival) ? 4 : 1.5
    drive.drift = clamp(drive.drift, -reach, reach)
    return drive
  }
  const ready = race.mayAttack(rival)
  const drive = hold(rival, race, ready ? CLOSE_GAP : HOVER_GAP, 0)
  const dx = Math.abs(rival.x - race.player.x)
  const ds = Math.abs(rival.s - race.player.s)
  if (ready && dx < 2.4 && ds < 1.5) race.rivalAttacks(rival, 'strike')
  return drive
}

/** Backs off to one side, then throws the whole bike across. */
export function ram(rival: Rival, race: Race): Drive {
  const { attack } = rival
  const drive = hold(rival, race, RAM_GAP, 0)
  if (!attack) {
    const lined = Math.abs(rival.s - race.player.s) < 1.6
    if (lined && race.mayAttack(rival)) race.rivalAttacks(rival, 'ram')
    return drive
  }
  if (isWindingUp(rival)) return drive
  const pushing = attack.time < attack.move.windup + attack.move.active
  return { ...drive, drift: pushing ? attack.side * 16 : 0, driftRate: pushing ? 14 : 4 }
}

/** Rides in front of the player and leaves mines in their way. */
export function runAndMine(rival: Rival, race: Race, dt: number, aheadBy: number, every: number): Drive {
  const { player } = race
  const ahead = rival.s - player.s
  rival.mineTimer -= dt
  if (rival.mineTimer <= 0 && ahead > 9 && ahead < 45) {
    rival.mineTimer = every
    race.dropMine(rival)
  }
  const weave = Math.sin(rival.modeTime * 1.7) * 2.6
  const room = BIKE.edge - 1
  return {
    speed: Math.min(74, player.v + clamp((aheadBy - ahead) * 1.2, -9, 12)),
    speedRate: 3,
    drift: clamp((clamp(player.x + weave, -room, room) - rival.x) * 2, -8, 8),
    driftRate: 5,
  }
}
