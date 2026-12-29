import type { Game } from '../play/game'
import { useGameState } from './hooks'
import { Icon } from './icons'

export function SoundToggle({ game }: { game: Game }) {
  const { muted } = useGameState(game)
  return (
    <button type="button" className="quiet" aria-pressed={!muted} onClick={() => game.setMuted(!muted)}>
      <Icon name={muted ? 'muted' : 'sound'} />
      {muted ? 'Sound off' : 'Sound on'}
    </button>
  )
}
