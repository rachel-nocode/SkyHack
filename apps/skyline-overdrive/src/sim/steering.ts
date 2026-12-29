import { isHeavy } from './bodies'
import { clamp, sideOf } from './math'
import type { Race } from './race'
import type { Drive } from './rider'
import type { Rival } from './rival'
import { LANES, ROAD_HALF_WIDTH } from './track'

/** Middle to middle, when two bikes ride close enough to trade blows. */
export const CLOSE_GAP = 1.75

/** Rides at a set distance beside the player. */
export function hold(rival: Rival, race: Race, gapX: number, aheadBy: number): Drive {
  const { player } = race
  const room = rival.body.edge - 0.35
  if (Math.abs(player.x + rival.side * CLOSE_GAP) > room) rival.side = sideOf(-player.x)
  const slot = clamp(player.x + rival.side * gapX, -room, room)
  return {
    speed: player.v + clamp((player.s + aheadBy - rival.s) * 2.4, -16, 16),
    speedRate: 5,
    drift: clamp((slot - rival.x) * 3.4, -7.5, 7.5),
    driftRate: 6,
  }
}

/** Metres of open road ahead at `x`. Kickers are for bikes, so anything bigger drives round them too. */
function roomAhead({ s, body }: Rival, { traffic, track }: Race, x: number, margin: number): number {
  const room = traffic.clearAhead(s, x, body.halfWidth + margin)
  if (!isHeavy(body)) return room
  return track.course.ramps.reduce((least, ramp) => {
    const inTheWay = ramp.halfWidth < ROAD_HALF_WIDTH && ramp.from + ramp.length > s && Math.abs(x - ramp.x) < ramp.halfWidth + body.halfWidth + margin
    return inTheWay ? Math.min(least, Math.max(0, ramp.from - s)) : least
  }, room)
}

/** Steers around whatever is in the way. Overrides whatever the rival was trying to do. */
export function dodge(rival: Rival, race: Race, drive: Drive): void {
  const look = clamp((rival.v - 26) * 1.15, 14, 60)
  if (roomAhead(rival, race, rival.x, 0.25) > look) return
  let best = rival.x
  let bestValue = -Infinity
  for (const lane of LANES) {
    const room = Math.min(roomAhead(rival, race, lane, 0.25), look + 25)
    const value = room - Math.abs(lane - rival.x) * 4
    if (value > bestValue) {
      bestValue = value
      best = lane
    }
  }
  drive.drift = clamp((best - rival.x) * 5, -11, 11)
  drive.driftRate = 9
  if (roomAhead(rival, race, rival.x, 0) < 6) drive.speed = Math.min(drive.speed, 30)
}
