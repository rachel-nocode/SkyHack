import { useRef } from 'react'
import type { Game } from '../../play/game'
import { BODIES, isHeavy } from '../../sim/bodies'
import { CHARGE_LOW, throb, type Delivery } from '../../sim/delivery'
import type { Fighter } from '../../sim/roster'
import { fill, POP, useFrame, useRaceEvent, write } from '../hooks'
import { FoeIcon, HEART } from '../icons'

/** Most of the gang that one wave can hold, backup included. */
const FOES = 6
/** How much of the battery fills up in a second, so that every charge can be seen going in. */
const FILLING = 1.1

/** The heart in the box with its battery, and who is still in the way. */
export function StoryPanel({ game }: { game: Game }) {
  const root = useRef<HTMLDivElement>(null)
  const heart = useRef<HTMLDivElement>(null)
  const percent = useRef<HTMLElement>(null)
  const gain = useRef<HTMLElement>(null)
  const wave = useRef<HTMLElement>(null)
  const foes = useRef<Array<HTMLElement | null>>([])
  const shown = useRef(1)
  useFrame(game, (dt) => {
    const { goal } = game.race
    if (goal.kind !== 'delivery') return
    const { charge, pulse } = goal
    shown.current = Math.min(charge, shown.current + FILLING * dt)
    fill(root.current, shown.current)
    root.current?.classList.toggle('low', shown.current < CHARGE_LOW)
    write(percent.current, String(Math.ceil(shown.current * 100)))
    if (heart.current) heart.current.style.transform = `scale(${(1 + (charge > 0 ? throb(pulse) * 0.17 : 0)).toFixed(3)})`
    write(wave.current, waveOf(goal))
    showFoes(foes.current, goal.left(game.race))
  })
  useRaceEvent(game, (event) => {
    if (event.type !== 'charge' || !gain.current) return
    write(gain.current, `+${Math.round(event.amount * 100)}`)
    gain.current.animate([{ opacity: 1, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1500 })
    root.current?.querySelector('.charge')?.animate(POP, { duration: 380, easing: 'ease-out' })
  })
  return (
    <div className="story" ref={root}>
      <div className="charge" role="img" aria-label="Battery of the box">
        <div className="heart" ref={heart}>
          <svg viewBox="0 0 32 30"><path d={HEART} /></svg>
          <svg viewBox="0 0 32 30" className="full"><path d={HEART} /></svg>
        </div>
        <strong ref={percent}>100</strong>
        <span>%</span>
        <em ref={gain} />
      </div>
      <div className="wave">
        <small><span>Wave </span><b ref={wave} /></small>
        {Array.from({ length: FOES }, (_, i) => <FoeIcon key={i} ref={(element) => { foes.current[i] = element }} />)}
      </div>
    </div>
  )
}

const waveOf = ({ wave, area: { waves } }: Delivery) => `${Math.max(1, wave)} of ${waves.length}`

function showFoes(icons: ReadonlyArray<HTMLElement | null>, left: readonly Fighter[]): void {
  icons.forEach((icon, i) => {
    if (!icon) return
    const foe = left[i]
    const kind = !foe ? '' : isHeavy(BODIES[foe.ride ?? 'bike']) ? (foe.ride === 'car' ? 'car' : 'truck') : 'rider'
    if (icon.dataset.kind !== kind) icon.dataset.kind = kind
    if (foe) icon.style.setProperty('--tone', foe.colors[1])
  })
}
