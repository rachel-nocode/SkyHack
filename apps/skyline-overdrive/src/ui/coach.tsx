import { useRef, useState } from 'react'
import type { Game } from '../play/game'
import type { RaceEvent } from '../sim/events'
import { Keys, type Action } from './controls-guide'
import { useFrame, useGameState, useRaceEvent } from './hooks'

type TipId = 'steer' | 'strike' | 'counter' | 'nitro' | 'kick'

interface Tip {
  id: TipId
  action: Action
  text: string
  /** True once the moment for this tip has come. */
  ready(game: Game): boolean
}

const nearest = ({ race }: Game) =>
  race.rivals.reduce((least, rival) => (rival.state === 'down' ? least : Math.min(least, Math.abs(rival.s - race.player.s))), Infinity)

/** Taught one at a time, at the moment each one is useful. Doing it once makes it go away for good. */
const TIPS: readonly Tip[] = [
  { id: 'steer', action: 'steer', text: 'Steer', ready: ({ race }) => race.time > 0.3 },
  { id: 'strike', action: 'strike', text: 'Strike', ready: (game) => nearest(game) < 7 },
  { id: 'counter', action: 'strike', text: 'Hit first while the ring closes', ready: ({ race }) => race.rivals.some((rival) => rival.attack !== null) },
  { id: 'nitro', action: 'nitro', text: 'Hold for nitro', ready: (game) => game.race.nitro > 0.45 && nearest(game) > 14 },
  { id: 'kick', action: 'kick', text: 'Kick them off the road', ready: (game) => game.race.time > 12 && nearest(game) < 6 },
]
const LONGEST = 4.5

const learned = new Set<TipId>()

function lessonFrom(event: RaceEvent): TipId | null {
  if (event.type === 'boost') return 'nitro'
  if (event.type === 'swing' && event.rider === 0) return event.kind === 'kick' ? 'kick' : 'strike'
  if (event.type === 'hit' && event.attacker === 0 && event.counter) return 'counter'
  return null
}

export function Coach({ game }: { game: Game }) {
  const { device } = useGameState(game)
  const [tip, setTip] = useState<Tip | null>(null)
  const shownFor = useRef(0)
  useRaceEvent(game, (event) => {
    const lesson = lessonFrom(event)
    if (!lesson) return
    learned.add(lesson)
    setTip((current) => (current?.id === lesson ? null : current))
  })
  useFrame(game, (dt) => {
    if (game.race.phase !== 'racing') return
    if (Math.abs(game.race.player.vx) > 4) learned.add('steer')
    if (tip) {
      shownFor.current += dt
      if (learned.has(tip.id) && shownFor.current > 0.8) setTip(null)
      else if (shownFor.current > LONGEST) {
        learned.add(tip.id)
        setTip(null)
      }
      return
    }
    const next = TIPS.find((candidate) => !learned.has(candidate.id) && candidate.ready(game))
    if (!next) return
    shownFor.current = 0
    setTip(next)
  })
  return (
    <div className="coach" role="status">
      {tip && (
        <p key={tip.id} data-action={tip.action}>
          <Keys device={device} action={tip.action} />
          {tip.text}
        </p>
      )}
    </div>
  )
}
