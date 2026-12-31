import { clamp, sideOf } from './math'
import type { Race } from './race'
import { extraWidth, isWindingUp, type Drive } from './rider'
import type { Rival } from './rival'
import { hold } from './steering'

/**
 * Cars and trucks fight with their weight. They line up beside the player, flash their lights,
 * then swing right across the road. They are too heavy to change their mind,
 * so braking or boosting out of the way always works, and the barrier does the rest.
 */

/** Air between the player and a car that is lining up. */
const SWIPE_ROOM = 1.9
/** How long one car waits for the other, so both can close in together. */
const PATIENCE = 2.2

const swipeGap = (rival: Rival, race: Race) => extraWidth(rival, race.player) + 1 + SWIPE_ROOM

function linedUp(rival: Rival, race: Race): boolean {
  const { player } = race
  const beside = Math.abs(rival.s - player.s) < rival.body.halfLength * 0.8
  return beside && Math.abs(rival.x - player.x) < swipeGap(rival, race) + 1.6
}

function swipe(rival: Rival, race: Race): Drive {
  const { attack } = rival
  const drive = hold(rival, race, swipeGap(rival, race), 0)
  if (!attack || isWindingUp(rival)) return { ...drive, speedRate: 1, drift: clamp(drive.drift, -3, 3) }
  const { windup, active } = attack.move
  const crossing = attack.time < windup + active && attack.touched.length === 0
  return { speed: rival.v, speedRate: 1, drift: crossing ? attack.side * 17 : 0, driftRate: crossing ? 8 : 4 }
}

/** The other car in a pair, while it is still in the fight. */
const partnerOf = (rival: Rival, { rivals }: Race): Rival | undefined =>
  rivals.find((other) => other !== rival && other.profile.style === 'crusher' && other.state !== 'down' && other.mode === 'fight')

/** One car swings alone. Two take a side each, and close on the player like a gate. */
export function crush(rival: Rival, race: Race): Drive {
  if (rival.attack) return swipe(rival, race)
  const gap = swipeGap(rival, race)
  const partner = partnerOf(rival, race)
  if (partner) {
    rival.side = rival.id < partner.id ? -1 : 1
    // No room on this side of the player, so this one blocks the way ahead instead.
    if (Math.abs(race.player.x + rival.side * gap) > rival.body.edge + 0.6) return hold(rival, race, 0, 9.5)
  }
  const drive = hold(rival, race, gap, 0)
  if (!linedUp(rival, race) || !race.mayAttack(rival)) return drive
  const together = partner !== undefined && linedUp(partner, race) && partner.attack === null && partner.state === 'ride'
  if (partner && !together && rival.cooldown > -PATIENCE) return drive
  race.rivalAttacks(rival, 'ram')
  if (together) race.rivalAttacks(partner, 'ram')
  return drive
}

/** A truck keeps ahead and rolls barrels back at the player. Come alongside, and it swings. */
export function haul(rival: Rival, race: Race, dt: number): Drive {
  if (rival.attack) return swipe(rival, race)
  const { player } = race
  const { aheadBy, every, barrels, top } = HAUL[rival.profile.style === 'warlord' ? 'warlord' : 'hauler'][rival.enraged ? 'angry' : 'calm']
  const ahead = rival.s - player.s
  if (linedUp(rival, race) && race.mayAttack(rival)) race.rivalAttacks(rival, 'ram')
  rival.mineTimer -= dt
  if (rival.mineTimer <= 0 && ahead > rival.body.halfLength + 7 && ahead < 60) {
    rival.mineTimer = every
    race.rollBarrels(rival, barrels)
  }
  const room = rival.body.edge - 0.3
  const lane = clamp(player.x * 0.75 + Math.sin(rival.modeTime * 0.7) * 2.2, -room, room)
  // Next to the player it picks a side and stays there, or it would drive over them.
  const beside = Math.abs(ahead) < rival.body.halfLength + 4
  const clear = extraWidth(rival, player) + 2
  const wanted = beside ? clamp(player.x + sideOf(rival.x - player.x) * clear, -room, room) : lane
  return {
    speed: clamp(player.v + (aheadBy - ahead) * 0.8, 30, top),
    speedRate: 1.5,
    drift: clamp((wanted - rival.x) * 1.5, -4, 4),
    driftRate: 2.6,
  }
}

const HAUL = {
  hauler: { calm: { aheadBy: 23, every: 1.9, barrels: 1, top: 60 }, angry: { aheadBy: 21, every: 1.3, barrels: 1, top: 61 } },
  warlord: { calm: { aheadBy: 26, every: 1.6, barrels: 1, top: 59 }, angry: { aheadBy: 23, every: 1.15, barrels: 2, top: 61 } },
} as const
