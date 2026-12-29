import { clamp, sideOf } from './math'
import { RAM, WEAPONS, type Move } from './moves'
import type { Race } from './race'
import { createRider, EDGE, isWindingUp, type Drive, type Rider, type Side } from './rider'
import type { RivalProfile } from './roster'
import { LANES } from './track'

/**
 * lead:    riding ahead, timed so the player reaches them at the right place on the course
 * fight:   alongside the player
 * escape:  the player took too long, sprinting away. Nitro can still catch them
 * chase:   the player got past, trying to get back
 * dropped: gave up
 */
export type RivalMode = 'lead' | 'fight' | 'escape' | 'chase' | 'dropped'

export interface Rival extends Rider {
  profile: RivalProfile
  moves: readonly Move[]
  mode: RivalMode
  modeTime: number
  side: Side
  cooldown: number
  mineTimer: number
  staggerFor: number
  enraged: boolean
}

const CLOSE_GAP = 1.75
const HOVER_GAP = 3.1
const RAM_GAP = 4.3
const FURTHEST_LEAD = 320
const CHASE_SECONDS = 8
const REMATCH_SECONDS = 6

export function createRival(id: number, profile: RivalProfile): Rival {
  const { health, weapon, weight, style, tell, damage } = profile
  const base = style === 'rammer' ? [RAM] : WEAPONS[weapon].moves
  return {
    ...createRider(id, health, weapon, weight),
    profile,
    moves: base.map((move) => ({ ...move, windup: tell, damage })),
    mode: 'lead',
    modeTime: 0,
    side: id % 2 === 0 ? 1 : -1,
    cooldown: 0.6,
    mineTimer: 1,
    staggerFor: 0,
    enraged: false,
  }
}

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

function setMode(rival: Rival, mode: RivalMode): void {
  rival.mode = mode
  rival.modeTime = 0
}

function updateMode(rival: Rival, race: Race): void {
  const { player } = race
  const gap = rival.s - player.s
  const { meetAt, leaveAt } = rival.profile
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
      else if (rival.modeTime > CHASE_SECONDS) setMode(rival, 'dropped')
      break
    case 'dropped':
      if (gap > -4) setMode(rival, 'fight')
      break
  }
}

/** How far ahead this rival should be, shrinking to nothing at the planned meeting point. */
function leadFor({ profile }: Rival, playerS: number): number {
  const distance = profile.meetAt - playerS
  const lead = distance > 0 ? (0.3 * distance * distance) / (distance + 130) : 0
  return Math.min(FURTHEST_LEAD, lead) + profile.spacing
}

const MODES: Record<RivalMode, (rival: Rival, race: Race, dt: number) => Drive> = {
  lead(rival, race) {
    const gap = rival.s - race.player.s
    const lane = LANES[rival.id % LANES.length]
    return {
      speed: clamp(race.player.v + (leadFor(rival, race.player.s) - gap) * 0.9, 36, 76),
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
    const gap = race.player.s - rival.s
    return {
      speed: Math.min(68, race.player.v + clamp(gap * 0.8, 2, 9)),
      speedRate: 2.4,
      drift: clamp((race.player.x + rival.side * HOVER_GAP - rival.x) * 2, -6, 6),
      driftRate: 5,
    }
  },
  dropped(rival) {
    return { speed: 46, speedRate: 1, drift: clamp((LANES[rival.id % 4] - rival.x) * 1.5, -4, 4), driftRate: 4 }
  },
}

const STYLES: Record<RivalProfile['style'], (rival: Rival, race: Race, dt: number) => Drive> = {
  brawler: duel,
  flanker(rival, race) {
    // Salt takes the left, Pepper the right, so the player is boxed in.
    rival.side = rival.id % 2 === 0 ? 1 : -1
    return duel(rival, race)
  },
  rammer(rival, race) {
    if (rival.attack) return charge(rival, race)
    const drive = hold(rival, race, RAM_GAP, 0)
    const lined = Math.abs(rival.s - race.player.s) < 1.6
    if (lined && race.mayAttack(rival)) race.rivalAttacks(rival, 'ram')
    return drive
  },
  bomber(rival, race, dt) {
    const running = rival.modeTime % 9 < 6.2
    return running ? runAndMine(rival, race, dt, 17, 1.9) : duel(rival, race)
  },
  leader(rival, race, dt) {
    const cycle = rival.modeTime % (rival.enraged ? 7.5 : 10)
    const surging = cycle > (rival.enraged ? 5 : 7.2)
    return surging ? runAndMine(rival, race, dt, 24, rival.enraged ? 0.7 : 1.1) : duel(rival, race)
  },
}

/** Rides at a set distance beside the player. */
function hold(rival: Rival, race: Race, gapX: number, aheadBy: number): Drive {
  const { player } = race
  const room = EDGE - 0.35
  if (Math.abs(player.x + rival.side * CLOSE_GAP) > room) rival.side = sideOf(-player.x)
  const slot = clamp(player.x + rival.side * gapX, -room, room)
  return {
    speed: player.v + clamp((player.s + aheadBy - rival.s) * 2.4, -16, 16),
    speedRate: 5,
    drift: clamp((slot - rival.x) * 3.4, -7.5, 7.5),
    driftRate: 6,
  }
}

function duel(rival: Rival, race: Race): Drive {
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

function charge(rival: Rival, race: Race): Drive {
  const { attack } = rival
  const drive = hold(rival, race, RAM_GAP, 0)
  if (!attack || isWindingUp(rival)) return drive
  const pushing = attack.time < attack.move.windup + attack.move.active
  return { ...drive, drift: pushing ? attack.side * 16 : 0, driftRate: pushing ? 14 : 4 }
}

function runAndMine(rival: Rival, race: Race, dt: number, aheadBy: number, every: number): Drive {
  const { player } = race
  const ahead = rival.s - player.s
  rival.mineTimer -= dt
  if (rival.mineTimer <= 0 && ahead > 9 && ahead < 45) {
    rival.mineTimer = every
    race.dropMine(rival)
  }
  const weave = Math.sin(rival.modeTime * 1.7) * 2.6
  return {
    speed: Math.min(74, player.v + clamp((aheadBy - ahead) * 1.2, -9, 12)),
    speedRate: 3,
    drift: clamp((clamp(player.x + weave, -EDGE + 1, EDGE - 1) - rival.x) * 2, -8, 8),
    driftRate: 5,
  }
}

/** Steers around traffic. Overrides whatever the rival was trying to do. */
function dodge(rival: Rival, race: Race, drive: Drive): void {
  const { traffic } = race
  const look = clamp((rival.v - 26) * 1.15, 14, 60)
  if (traffic.clearAhead(rival.s, rival.x, 0.75) > look) return
  let best = rival.x
  let bestValue = -Infinity
  for (const lane of LANES) {
    const room = Math.min(traffic.clearAhead(rival.s, lane, 0.75), look + 25)
    const value = room - Math.abs(lane - rival.x) * 4
    if (value > bestValue) {
      bestValue = value
      best = lane
    }
  }
  drive.drift = clamp((best - rival.x) * 5, -11, 11)
  drive.driftRate = 9
  if (traffic.clearAhead(rival.s, rival.x, 0.5) < 6) drive.speed = Math.min(drive.speed, 30)
}
