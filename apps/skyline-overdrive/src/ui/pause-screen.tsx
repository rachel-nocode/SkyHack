import type { Game } from '../play/game'
import { ControlsGuide } from './controls-guide'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import { SoundToggle } from './sound-toggle'

export function PauseScreen({ game }: { game: Game }) {
  const { device } = useGameState(game)
  const resume = () => game.pause(false)
  return (
    <main className="screen pause">
      <h2>Paused</h2>
      <MenuList
        game={game}
        onBack={resume}
        choices={[{ label: 'Ride on', act: resume }, { label: 'Start over', act: () => void game.again() }, { label: 'Quit', act: () => void game.toTitle() }]}
      />
      <ControlsGuide device={device} />
      <SoundToggle game={game} />
    </main>
  )
}
