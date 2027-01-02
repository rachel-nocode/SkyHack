import type { Game } from '../../play/game'
import { useRadio } from '../hooks'
import { Said } from '../said'

/** Whoever is on the radio, as a caption. */
export function RadioLine({ game }: { game: Game }) {
  const line = useRadio(game)
  return line && <Said key={line.text} line={line} className="radio paper strip" />
}
