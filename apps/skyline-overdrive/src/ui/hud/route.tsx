import { useRef } from 'react'
import type { Game } from '../../play/game'
import { clamp01 } from '../../sim/math'
import { ghostOf } from '../../sim/quick-race'
import { clock, gap } from '../format'
import { useFrame, write } from '../hooks'

/** More of the gang than this is never on the road at once. */
const MARKS = 8
/** Seconds after the start in which nobody is ahead of anybody. */
const TOGETHER = 2

/** The whole road from above, with everyone on it. */
export function Route({ game }: { game: Game }) {
  const time = useRef<HTMLSpanElement>(null)
  const you = useRef<HTMLElement>(null)
  const ghostly = useRef<HTMLElement>(null)
  const lead = useRef<HTMLSpanElement>(null)
  const others = useRef<Array<HTMLElement | null>>([])
  const { length, stretches, gaps } = game.race.track.course
  const along = (s: number) => `${(clamp01(s / length) * 100).toFixed(2)}%`
  useFrame(game, () => {
    const { race } = game
    write(time.current, clock(race.time))
    if (you.current) you.current.style.left = along(race.player.s)
    const ghost = ghostOf(race)
    if (ghost && ghostly.current && lead.current && race.phase === 'racing') {
      const ahead = ghost.timeAt(race.player.s) - race.time
      ghostly.current.style.left = along(ghost.rider.s)
      write(lead.current, race.time < TOGETHER ? '' : gap(ahead, ghost.ride.tag))
      lead.current.classList.toggle('behind', ahead < 0)
    }
    const riding = race.rivals.filter(({ state }) => state !== 'down')
    others.current.forEach((mark, i) => {
      const rival = riding[i]
      mark?.classList.toggle('out', !rival)
      if (mark && rival) Object.assign(mark.style, { left: along(rival.s), background: rival.profile.colors[1] })
    })
  })
  return (
    <div className="route">
      <div className="track">
        {stretches.slice(1).map(({ from }) => <b key={from} style={{ left: along(from) }} />)}
        {gaps.map(({ from }) => <u key={from} style={{ left: along(from), width: '1.6%' }} />)}
        {Array.from({ length: MARKS }, (_, i) => <i key={i} className="out" ref={(element) => { others.current[i] = element }} />)}
        {ghostOf(game.race) && <em className="ghost" ref={ghostly} />}
        <em ref={you} />
      </div>
      <span ref={time}>0:00.0</span>
      <span className="lead" ref={lead} />
    </div>
  )
}
