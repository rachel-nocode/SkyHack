import { useEffect, useRef, useState } from 'react'
import type { KnockoutCause, PickupKind, RaceEvent } from '../sim/events'
import { ROSTER } from '../sim/roster'
import { POINTS } from '../sim/score'
import type { Game } from '../play/game'
import { points } from './format'
import { useRaceEvent } from './hooks'

interface Line {
  id: number
  title: string
  detail?: string
  tone?: 'hot' | 'cool' | 'boss' | 'calm'
  /** Out of the way of the picture, like the caption on a film. */
  caption?: boolean
  /** Milliseconds to hold back, while something else has the middle of the screen. */
  wait?: number
}

const HOW: Record<KnockoutCause, string> = {
  strike: 'Clean hit', kick: 'Kicked off the bike', barrier: 'Into the barrier', traffic: 'Into traffic', mine: 'By their own mine',
}
const FOUND: Record<PickupKind, string> = { hammer: 'Sledge', chain: 'Chain', repair: 'Armour repaired', nitro: 'Nitro' }

let nextId = 1

/** Keeps a short list of messages that remove themselves. */
function useLines(limit: number, life: number): readonly [Line[], (line: Omit<Line, 'id'>) => void] {
  const [lines, setLines] = useState<Line[]>([])
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const running = timers.current
    return () => running.forEach((timer) => window.clearTimeout(timer))
  }, [])
  const later = (job: () => void, wait: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      job()
    }, wait)
    timers.current.add(timer)
  }
  const show = (line: Omit<Line, 'id'>) => {
    const id = nextId
    nextId += 1
    setLines((current) => [...current, { ...line, id }].slice(-limit))
    later(() => setLines((current) => current.filter((other) => other.id !== id)), life)
  }
  const add = (line: Omit<Line, 'id'>) => {
    if (line.wait) later(() => show(line), line.wait)
    else show(line)
  }
  return [lines, add]
}

/** The big moments, across the middle of the screen. */
function headline(event: RaceEvent): Omit<Line, 'id'> | null {
  switch (event.type) {
    case 'knockout': {
      const { name, style } = ROSTER[event.rider - 1]
      const how = event.overEdge ? 'Over the edge' : HOW[event.cause]
      return { title: `${name} is out`, detail: `${how}  +${points(event.score)}`, tone: style === 'leader' ? 'boss' : 'hot', caption: true }
    }
    case 'stretch':
      // The first stretch starts on "Go", which fills the screen for a moment.
      return { title: event.name, detail: STRETCH_NOTES[event.id], tone: 'calm', wait: event.id === 'golden' ? 600 : 0 }
    case 'leaderEnraged':
      return { title: 'Vesper is furious', detail: 'Faster swings, more mines', tone: 'boss' }
    case 'leap':
      return { title: 'Hold on', tone: 'cool' }
    case 'escaped':
      return { title: `${ROSTER[event.rider - 1].name} is getting away`, tone: 'cool' }
    case 'finish':
      return { title: event.place === 1 ? 'You own the skyline' : 'Finish', tone: 'calm' }
    default:
      return null
  }
}

const STRETCH_NOTES: Record<Extract<RaceEvent, { type: 'stretch' }>['id'], string> = {
  golden: 'Moth and Grit ride ahead', atrium: 'Anvil charges. Swerve at the last second', thunderhead: 'The bridge is out. Hit the ramp', afterdark: 'Vesper is in front. Take the lead',
}

export function Callouts({ game }: { game: Game }) {
  const [lines, add] = useLines(1, 1900)
  useRaceEvent(game, (event) => {
    const line = headline(event)
    if (line) add(line)
  })
  return (
    <div className="callouts" role="status">
      {lines.map(({ id, title, detail, tone = 'hot', caption }) => (
        <p key={id} className={`callout ${tone}${caption ? ' caption' : ''}`}>
          <strong>{title}</strong>
          {detail && <span>{detail}</span>}
        </p>
      ))}
    </div>
  )
}

/** Small rewards that stack up under the score. */
function reward(event: RaceEvent): Omit<Line, 'id'> | null {
  switch (event.type) {
    case 'hit':
      if (event.attacker !== 0) return null
      if (event.counter) return { title: 'Counter', detail: `+${POINTS.counter}`, tone: 'cool' }
      return event.heavy ? { title: 'Heavy hit', detail: `+${POINTS.heavy}` } : null
    case 'nearMiss':
      return { title: 'Near miss', detail: `+${event.score}` }
    case 'blocked':
      return { title: 'Blocked. Kick to break it', tone: 'cool' }
    case 'ramMissed':
      return { title: 'Anvil hit the wall', tone: 'cool' }
    case 'weaponBroke':
      return { title: 'Weapon broke' }
    case 'pickup':
      return { title: FOUND[event.kind], tone: 'cool' }
    default:
      return null
  }
}

export function Feed({ game }: { game: Game }) {
  const [lines, add] = useLines(3, 1500)
  useRaceEvent(game, (event) => {
    const line = reward(event)
    if (line) add(line)
  })
  return (
    <ul className="feed">
      {lines.map(({ id, title, detail, tone }) => (
        <li key={id} className={tone}>
          {title}
          {detail && <b>{detail}</b>}
        </li>
      ))}
    </ul>
  )
}

export function Countdown({ game }: { game: Game }) {
  const [beat, setBeat] = useState<{ key: number; text: string } | null>(null)
  useRaceEvent(game, (event) => {
    if (event.type === 'count') setBeat({ key: event.value, text: String(event.value) })
    else if (event.type === 'go') setBeat({ key: 0, text: 'Go' })
  })
  return <div className="countdown">{beat && <strong key={beat.key} className={beat.key === 0 ? 'go' : ''}>{beat.text}</strong>}</div>
}
