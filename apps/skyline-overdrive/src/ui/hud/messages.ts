import { ARRIVED, STORY } from '../../play/story'
import { isHeavy } from '../../sim/bodies'
import type { GateBonus, KnockoutCause, PickupKind, RaceEvent } from '../../sim/events'
import { POWERS } from '../../sim/powers'
import { ghostOf } from '../../sim/quick-race'
import { PLAYER_ID, type Race } from '../../sim/race'
import { isBoss } from '../../sim/roster'
import { POINTS, type Rank } from '../../sim/score'
import type { StretchId } from '../../sim/track'
import { points } from '../format'

export interface Message {
  title: string
  detail?: string
  tone?: 'hot' | 'cool' | 'boss' | 'calm'
  /** Out of the way of the picture, like the caption on a film. */
  caption?: boolean
  /** Milliseconds to hold back, while something else has the middle of the screen. */
  wait?: number
  /** Stamped under the words. */
  rank?: Rank
}

const HOW: Record<KnockoutCause, string> = {
  strike: 'Clean hit', kick: 'Kicked off the bike', barrier: 'Into the barrier', traffic: 'Into traffic', mine: 'By their own mine',
  barrel: 'By their own barrel', crash: 'Hit by their own', fall: 'Missed the jump', gate: 'Under the gate', shock: 'By lightning', ram: 'Run over',
}
const EARNED: Record<GateBonus, string> = { charge: 'Battery left', clean: 'No wrecks', everyone: 'Everyone beaten' }
const FOUND: Record<PickupKind, string> = { hammer: 'Sledge', chain: 'Chain', repair: 'Armour repaired', nitro: 'Nitro', cell: 'Power cell' }
/** Who waits where in the quick race. */
const AHEAD: Partial<Record<StretchId, string>> = {
  golden: 'Moth and Grit ride ahead', atrium: 'Anvil charges. Swerve at the last second', thunderhead: 'The bridge is out. Hit the ramp', afterdark: 'Vesper is in front. Take the lead',
}
/** Milliseconds the camera needs from the start screen down to the bike. */
const TAKE_OFF = 1300
const TANKS_LEFT = ['', 'One tank left', 'Two tanks left', 'Three tanks left']

const rivalOf = ({ rivals }: Race, id: number) => rivals[id - 1]
const nameOf = (race: Race, id: number) => rivalOf(race, id).profile.name

/** The big moments, across the middle of the screen. */
export function headline(event: RaceEvent, race: Race): Message | null {
  const { goal } = race
  switch (event.type) {
    case 'knockout': {
      const { profile, body } = rivalOf(race, event.rider)
      const how = event.overEdge ? 'Over the edge' : isHeavy(body) && event.cause === 'strike' ? 'Beaten to scrap' : HOW[event.cause]
      const detail = event.score > 0 ? `${how}  +${points(event.score)}` : how
      return { title: `${profile.name} is out`, detail, tone: isBoss(profile) ? 'boss' : 'hot', caption: true }
    }
    case 'stretch':
      if (goal.kind === 'race') return { title: event.name, detail: AHEAD[event.id], tone: 'calm', wait: event.id === 'golden' ? 600 : 0 }
      // The first wave has already said where the story is.
      return race.time > 1 ? { title: event.name, tone: 'calm' } : null
    case 'wave': {
      if (goal.kind !== 'delivery') return null
      const { title = goal.area.name, note, foes } = goal.current
      return { title, detail: note, tone: foes.some(({ foe }) => isBoss(foe)) ? 'boss' : 'calm', ...(race.waits && race.time < 1 && { wait: TAKE_OFF }) }
    }
    case 'waveCleared': {
      // With three signs in sight there is something better to look at.
      if (goal.kind !== 'delivery' || event.number < goal.area.waves.length || goal.offering) return null
      return { title: 'Road clear', detail: STORY[goal.area.id].onwards, tone: 'calm', wait: 1400 }
    }
    case 'leaderEnraged':
      return { title: `${nameOf(race, event.rider)} is furious`, detail: goal.kind === 'race' ? 'Faster swings, more mines' : 'Faster swings', tone: 'boss' }
    case 'tankBurst':
      return event.left > 0 ? { title: TANKS_LEFT[event.left], tone: 'hot' } : null
    case 'chargeLow':
      return { title: 'Battery low', detail: 'Knock somebody out, or find a cell', tone: 'boss' }
    case 'leap':
      return { title: 'Hold on', tone: 'cool' }
    case 'spared':
      return { title: POWERS.guard.name, detail: 'That one did not count', tone: 'cool' }
    case 'overdrive':
      return event.on && event.blast ? { title: 'Overdrive' } : null
    case 'escaped':
      return { title: `${nameOf(race, event.rider)} is getting away`, tone: 'cool' }
    case 'finish':
      if (goal.kind === 'race') return { title: goal.place === 1 ? 'You own the skyline' : 'Finish', tone: 'calm' }
      if (goal.lost) return { title: 'The battery is flat', tone: 'boss' }
      // On every road but the last, the gate has the last word.
      return goal.kind === 'delivery' && goal.arrival ? { title: 'You made it', detail: ARRIVED, tone: 'calm' } : null
    case 'gateShut':
      return goal.kind === 'delivery' && goal.ridesOn ? { title: 'You made it', tone: 'calm', rank: goal.stats?.rank } : null
    default:
      return null
  }
}

/** Small rewards that stack up under the score. */
export function reward(event: RaceEvent, race: Race): Message | null {
  switch (event.type) {
    case 'hit':
      if (event.attacker !== PLAYER_ID) return null
      if (event.counter) return { title: 'Counter', detail: `+${POINTS.counter}`, tone: 'cool' }
      return event.heavy ? { title: 'Heavy hit', detail: `+${POINTS.heavy}` } : null
    case 'batted':
      return { title: 'Barrel sent back', detail: `+${POINTS.counter}`, tone: 'cool' }
    case 'nearMiss':
      return { title: 'Near miss', detail: `+${event.score}` }
    case 'smashed':
      return { title: 'Smashed', detail: `+${POINTS.smash}` }
    case 'rammed':
      return { title: event.hard ? 'Rammed' : 'Spiked', detail: `+${POINTS.heavy}` }
    case 'overdrive':
      return !event.on && event.left > 0 && race.phase === 'racing' ? { title: 'Fire saved' } : null
    case 'blocked':
      return { title: rivalOf(race, event.rider).tanks.length > 0 ? 'Only the tanks break' : 'Blocked. Kick to break it', tone: 'cool' }
    case 'ramMissed':
      return { title: `${nameOf(race, event.rider)} hit the wall`, tone: 'cool' }
    case 'crunch':
      return { title: `${nameOf(race, event.rider)} hit ${nameOf(race, event.other)}`, tone: 'cool' }
    case 'waveCleared':
      return { title: 'Wave beaten' }
    case 'gateBonus':
      return { title: EARNED[event.bonus], detail: `+${points(event.score)}` }
    case 'weaponBroke':
      return { title: 'Weapon broke' }
    case 'pickup':
      return { title: FOUND[event.kind], tone: 'cool' }
    case 'ghost': {
      const tag = ghostOf(race)?.ride.tag
      return event.ahead ? { title: `You passed ${tag}`, tone: 'cool' } : { title: `${tag} passed you` }
    }
    default:
      return null
  }
}
