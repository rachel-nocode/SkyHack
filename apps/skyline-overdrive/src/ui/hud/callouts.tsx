import { useEffect, useRef, useState } from 'react'
import type { Game } from '../../play/game'
import { ghostOf } from '../../sim/quick-race'
import { clock } from '../format'
import { useRaceEvent } from '../hooks'
import { Stamp } from '../result-parts'
import { headline, reward, type Message } from './messages'

interface Shown extends Message {
  id: number
}

let nextId = 1

/** Keeps a short list of messages that remove themselves. One that was held back is dropped if the ride ends first. */
function useMessages(game: Game, limit: number, life: number): readonly [Shown[], (message: Message) => void] {
  const [messages, setMessages] = useState<Shown[]>([])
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
  const show = (message: Message) => {
    const id = nextId
    nextId += 1
    setMessages((current) => (current.some((other) => sameNews(other, message)) ? current : [...current, { ...message, id }].slice(-limit)))
    later(() => setMessages((current) => current.filter((other) => other.id !== id)), life)
  }
  const add = (message: Message) => {
    if (message.wait) later(() => game.race.phase === 'racing' && show(message), message.wait)
    else show(message)
  }
  return [messages, add]
}

/** Points add up, so they may repeat. A plain note that is still on screen does not. */
const sameNews = (one: Message, other: Message) => !one.detail && one.title === other.title

export function Callouts({ game }: { game: Game }) {
  const [messages, add] = useMessages(game, 1, 1900)
  useRaceEvent(game, (event) => {
    const message = headline(event, game.race)
    if (message) add(message)
  })
  return (
    <div className="callouts" role="status">
      {messages.map(({ id, title, detail, tone = 'hot', caption, rank }) => (
        <p key={id} className={`callout ${tone}${caption ? ' caption' : ''}`}>
          <strong className="worn">{title}</strong>
          {detail && <span className="paper strip">{detail}</span>}
          {rank && <Stamp rank={rank} />}
        </p>
      ))}
    </div>
  )
}

export function Feed({ game }: { game: Game }) {
  const [messages, add] = useMessages(game, 3, 1500)
  useRaceEvent(game, (event) => {
    const message = reward(event, game.race)
    if (message) add(message)
  })
  return (
    <ul className="feed">
      {messages.map(({ id, title, detail, tone }) => (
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
  const ghost = ghostOf(game.race)
  const gone = beat?.key === 0
  return (
    <div className="countdown">
      {beat && <strong key={beat.key} className={gone ? 'worn go' : 'worn'}>{beat.text}</strong>}
      {ghost && <p className={gone ? 'paper strip gone' : 'paper strip'}>Beat <b>{ghost.ride.tag}</b> {clock(ghost.ride.seconds)}</p>}
    </div>
  )
}
