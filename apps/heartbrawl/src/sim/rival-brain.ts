import { duel, HOVER_GAP, ram, runAndMine } from './bike-brain'
import { isHeavy } from './bodies'
import { clamp } from './math'
import type { Race } from './race'
import { extraWidth, type Drive } from './rider'
import { setMode, type Rival, type RivalMode } from './rival'
import type { FighterStyle } from './roster'
import { dodge } from './steering'
import { LANES } from './track'
import { crush, haul, pullOut } from './vehicle-brain'

const FURTHEST_LEAD = 320
const REMATCH_SECONDS = 6

/** Racers have a race to win. Hunters only want the player, so they wait, and they always come back. */
const PACE = {
  racer: { slowest: 36, top: 68, closing: [2, 9], patience: 8 },
  hunter: { slowest: 21, top: 98, closing: [6, 20], patience: Infinity },
} as const
const paceOf = ({ meeting }: Rival) => PACE[meeting.hunts ? 'hunter' : 'racer']

/** Decides where a rival wants to go this step, and starts attacks. */
export function driveRival(rival: Rival, race: Race, dt: number): Drive {
  rival.cooldown -= dt
  rival.modeTime += dt
  if (rival.state === 'stagger') {
    // Knocked off line: slides sideways and drops back, which breaks up the exchange.
    if (rival.stateTime < rival.staggerFor) return { speed: race.player.v - 8, speedRate: 4, drift: 0, driftRate: 2.6 }
    rival.state = 'ride'
  }
  updateMode(rival, race)
  const drive = MODES[rival.mode](rival, race, dt)
  dodge(rival, race, drive)
  return drive
}

function updateMode(rival: Rival, race: Race): void {
  const { player } = race
  const gap = rival.s - player.s
  const { meetAt, leaveAt } = rival.meeting
  switch (rival.mode) {
    case 'lead':
      if (player.s > meetAt - 60 ? gap < 30 : gap < 7 && race.time > 5) setMode(rival, 'fight')
      break
    case 'fight':
      if (gap < -8) setMode(rival, 'chase')
      else if (player.s > leaveAt && !rival.attack && rival.modeTime > REMATCH_SECONDS) {
        setMode(rival, 'escape')
        race.rivalEscapes(rival)
      }
      break
    case 'escape':
      if (gap < 6 && rival.modeTime > 3) setMode(rival, 'fight')
      break
    case 'chase':
      if (gap > -5) setMode(rival, 'fight')
      else if (rival.modeTime > paceOf(rival).patience) setMode(rival, 'dropped')
      break
    case 'dropped':
      if (gap > -4) setMode(rival, 'fight')
      break
  }
}

/** How far ahead this rival should be, shrinking to nothing at the planned meeting point. */
function leadFor({ meeting }: Rival, playerS: number): number {
  const distance = meeting.meetAt - playerS
  const lead = distance > 0 ? (0.3 * distance * distance) / (distance + 130) : 0
  return Math.min(FURTHEST_LEAD, lead) + meeting.spacing
}

const MODES: Record<RivalMode, (rival: Rival, race: Race, dt: number) => Drive> = {
  lead(rival, race) {
    const gap = rival.s - race.player.s
    const lane = LANES[rival.id % LANES.length]
    return {
      speed: clamp(race.player.v + (leadFor(rival, race.player.s) - gap) * 0.9, paceOf(rival).slowest, 76),
      speedRate: 1.6,
      drift: clamp((lane - rival.x) * 1.6, -5, 5),
      driftRate: 4,
    }
  },
  fight(rival, race, dt) {
    return STYLES[rival.profile.style](rival, race, dt)
  },
  escape(rival, race) {
    const wanted = 90 + rival.id * 9
    const gap = rival.s - race.player.s
    const lane = LANES[rival.id % LANES.length]
    return {
      speed: clamp(race.player.v + (wanted - gap) * 0.5, 40, 67),
      speedRate: 2.4,
      drift: clamp((lane - rival.x) * 1.6, -5, 5),
      driftRate: 4,
    }
  },
  chase(rival, race) {
    const { player } = race
    const { top, closing: [least, most] } = paceOf(rival)
    const held = isHeavy(rival.body) ? pullOut(rival, player) : null
    const closing = held === null ? clamp((player.s - rival.s) * 0.8, least, most) : Math.min(held, most)
    const beside = HOVER_GAP + extraWidth(rival, player)
    return {
      speed: Math.min(top, player.v + closing),
      speedRate: held === null ? 2.4 : 5,
      drift: clamp((player.x + rival.side * beside - rival.x) * 2, -6, 6),
      driftRate: 5,
    }
  },
  dropped(rival) {
    return { speed: 46, speedRate: 1, drift: clamp((LANES[rival.id % 4] - rival.x) * 1.5, -4, 4), driftRate: 4 }
  },
}

const STYLES: Record<FighterStyle, (rival: Rival, race: Race, dt: number) => Drive> = {
  brawler: duel,
  flanker(rival, race) {
    // One takes the left, the other the right, so the player is boxed in.
    rival.side = rival.id % 2 === 0 ? 1 : -1
    return duel(rival, race)
  },
  rammer: ram,
  bomber(rival, race, dt) {
    const running = rival.modeTime % 9 < 6.2
    return running ? runAndMine(rival, race, dt, 17, 1.9) : duel(rival, race)
  },
  leader(rival, race, dt) {
    const cycle = rival.modeTime % (rival.enraged ? 7.5 : 10)
    const surging = cycle > (rival.enraged ? 5 : 7.2)
    return surging ? runAndMine(rival, race, dt, 24, rival.enraged ? 0.7 : 1.1) : duel(rival, race)
  },
  crusher: crush,
  hauler: haul,
  warlord: haul,
}
