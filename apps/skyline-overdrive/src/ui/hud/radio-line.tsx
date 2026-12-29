import type { CSSProperties } from 'react'
import type { Game } from '../../play/game'
import { SPEAKERS } from '../../play/story'
import { useRadio } from '../hooks'

/** Whoever is on the radio, as a caption. */
export function RadioLine({ game }: { game: Game }) {
  const line = useRadio(game)
  if (!line?.who) return null
  const { name, tone } = SPEAKERS[line.who]
  return (
    <p key={line.text} className="radio" style={{ '--tone': tone } as CSSProperties}>
      <strong>{name}</strong>
      {line.text}
    </p>
  )
}
