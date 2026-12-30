import { useRef, useState } from 'react'
import type { Game } from '../../play/game'
import { isHeavy } from '../../sim/bodies'
import type { RaceEvent } from '../../sim/events'
import { PLAYER_ID } from '../../sim/race'
import { Keys, type Action } from '../controls-guide'
import { useFrame, useGameState, useRaceEvent } from '../hooks'

type TipId = 'overdrive' | 'steer' | 'strike' | 'counter' | 'dodge' | 'bat' | 'nitro' | 'kick'

interface Tip {
  id: TipId
  action: Action
  text: string
  /** For thumbs, when the button is not one they can see. */
  thumbs?: string
  /** True once the moment for this tip has come. */
  ready(game: Game): boolean
}

const nearest = ({ race }: Game, bikesOnly = false) =>
  race.rivals.reduce((least, { state, body, s }) => (state === 'down' || (bikesOnly && isHeavy(body)) ? least : Math.min(least, Math.abs(s - race.player.s))), Infinity)

/** True while anyone of this size is about to attack. */
const threat = ({ race }: Game, heavy: boolean) => race.rivals.some(({ attack, body }) => attack !== null && isHeavy(body) === heavy)

/** Taught one at a time, at the moment each one is useful. Doing it once makes it go away for good. */
const TIPS: readonly Tip[] = [
  { id: 'overdrive', action: 'overdrive', text: 'Overdrive', thumbs: 'Tap the flame', ready: ({ race }) => race.overdrive.ready },
  { id: 'dodge', action: 'brake', text: 'Brake when its lights flash', thumbs: 'Lights flash? Left thumb down to brake', ready: (game) => threat(game, true) },
  { id: 'bat', action: 'strike', text: 'Swing at the barrels', ready: ({ race }) => race.hazards.barrels.some(({ s }) => s - race.player.s < 60) },
  { id: 'steer', action: 'steer', text: 'Steer', ready: ({ race }) => race.time > 0.3 },
  { id: 'strike', action: 'strike', text: 'Strike', ready: (game) => nearest(game) < 7 },
  { id: 'counter', action: 'strike', text: 'Hit first while the ring closes', ready: (game) => threat(game, false) },
  { id: 'nitro', action: 'nitro', text: 'Hold for nitro', ready: (game) => game.race.nitro > 0.45 && nearest(game) > 14 },
  { id: 'kick', action: 'kick', text: 'Kick them off the road', ready: (game) => game.race.time > 12 && nearest(game, true) < 6 },
]
const LONGEST = 4.5

const learned = new Set<TipId>()

function lessonFrom(event: RaceEvent): TipId | null {
  if (event.type === 'boost') return 'nitro'
  if (event.type === 'batted') return 'bat'
  if (event.type === 'overdrive') return 'overdrive'
  if (event.type === 'swing' && event.rider === PLAYER_ID) return event.kind === 'kick' ? 'kick' : 'strike'
  if (event.type === 'hit' && event.attacker === PLAYER_ID && event.counter) return 'counter'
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
          {(device === 'touch' && tip.thumbs) || tip.text}
        </p>
      )}
    </div>
  )
}
