import { useRef } from 'react'
import type { Game } from '../../play/game'
import { clamp01 } from '../../sim/math'
import { ghostOf } from '../../sim/quick-race'
import { clock } from '../format'
import { useFrame, write } from '../hooks'
import { Lead } from './lead'

/** More of the gang than this is never on the road at once. */
const MARKS = 8

/** The whole road from above, with everyone on it. In the story, the heart's battery is the only clock. */
export function Route({ game }: { game: Game }) {
  const time = useRef<HTMLSpanElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const ghostly = useRef<HTMLElement>(null)
  const others = useRef<Array<HTMLElement | null>>([])
  const { length, stretches, gaps } = game.race.track.course
  const along = (s: number) => `${(clamp01(s / length) * 100).toFixed(2)}%`
  useFrame(game, () => {
    const { race } = game
    write(time.current, clock(race.time))
    track.current?.style.setProperty('--you', along(race.player.s))
    const ghost = ghostOf(race)
    if (ghost && ghostly.current && race.phase === 'racing') ghostly.current.style.left = along(ghost.rider.s)
    const riding = race.rivals.filter(({ state }) => state !== 'down')
    others.current.forEach((mark, i) => {
      const rival = riding[i]
      mark?.classList.toggle('out', !rival)
      if (mark && rival) Object.assign(mark.style, { left: along(rival.s), background: rival.profile.colors[1] })
    })
  })
  return (
    <div className="route">
      <div className="track" ref={track}>
        {stretches.slice(1).map(({ from }) => <b key={from} style={{ left: along(from) }} />)}
        {gaps.map(({ from }) => <u key={from} style={{ left: along(from) }} />)}
        {Array.from({ length: MARKS }, (_, i) => <i key={i} className="out" ref={(element) => { others.current[i] = element }} />)}
        {ghostOf(game.race) && <em className="ghost" ref={ghostly} />}
        <em />
      </div>
      {game.race.goal.kind === 'race' && <span ref={time}>0:00.0</span>}
      <Lead game={game} />
    </div>
  )
}
