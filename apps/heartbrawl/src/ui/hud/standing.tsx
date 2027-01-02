import { useRef, type CSSProperties } from 'react'
import type { Game } from '../../play/game'
import { FIELD_SIZE, ROSTER } from '../../sim/roster'
import { ordinal } from '../format'
import { POP, useFrame, useRaceEvent, write } from '../hooks'

/** The player's place in the quick race, and who they already took out of it. */
export function Standing({ game }: { game: Game }) {
  return (
    <>
      <Place game={game} />
      <Knockouts game={game} />
    </>
  )
}

function Place({ game }: { game: Game }) {
  const root = useRef<HTMLDivElement>(null)
  const number = useRef<HTMLElement>(null)
  const suffix = useRef<HTMLElement>(null)
  useFrame(game, () => {
    const { goal } = game.race
    if (goal.kind !== 'race') return
    write(number.current, String(goal.place))
    write(suffix.current, ordinal(goal.place))
  })
  useRaceEvent(game, (event) => {
    if (event.type === 'place' && event.gained) root.current?.animate(POP, { duration: 380, easing: 'ease-out' })
  })
  return (
    <div className="place" ref={root}>
      <strong ref={number}>{FIELD_SIZE}</strong>
      <span>
        <em ref={suffix}>th</em>
        <small>of {FIELD_SIZE}</small>
      </span>
    </div>
  )
}

/** A helmet in each rival's colour. They get crossed out as riders go down. */
function Knockouts({ game }: { game: Game }) {
  const root = useRef<HTMLDivElement>(null)
  useFrame(game, () => {
    const marks = root.current?.children
    if (!marks) return
    game.race.rivals.forEach((rival, i) => marks[i]?.classList.toggle('out', rival.state === 'down'))
  })
  return (
    <div className="knockouts" ref={root} role="img" aria-label="Rivals still riding">
      {ROSTER.map(({ name, colors }) => (
        <svg key={name} viewBox="0 0 24 22" style={{ '--tone': colors[1] } as CSSProperties}>
          <path d="M2.900 13.500C2.500 7 7.100 2.500 13 2.500c5 0 8.300 3.100 8.800 6.700l-9.600 1.200c-1.200.2-1.600 1.200-1.300 2.200l.7 2.200c.3.8 1 1.200 1.800 1.200h7.900l-.6 2.400c-.2.8-.8 1.200-1.600 1.200H8.500c-3.300 0-5.400-2.600-5.600-6.100z" />
          <path d="m4 3 16 16M20 3 4 19" />
        </svg>
      ))}
    </div>
  )
}
