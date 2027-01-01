import type { Game } from '../play/game'
import { ControlsGuide } from './controls-guide'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import { Slip } from './paper/slip'
import { PowerList } from './power-list'
import { SoundToggle } from './sound-toggle'

export function PauseScreen({ game }: { game: Game }) {
  const { device } = useGameState(game)
  const { owned } = game.race.powers
  const resume = () => game.pause(false)
  return (
    <main className="screen pause">
      <Slip
        head={(
          <>
            <h2 className="worn">Paused</h2>
            <ControlsGuide device={device} />
            {owned.length > 0 && <PowerList powers={owned} />}
          </>
        )}
        ends={(
          <MenuList
            game={game}
            onBack={resume}
            choices={[{ label: 'Ride on', act: resume }, { label: 'Start over', act: () => void game.again() }, { label: 'Quit', act: () => void game.toTitle() }]}
          />
        )}
      />
      <footer className="small-print"><SoundToggle game={game} /></footer>
    </main>
  )
}
