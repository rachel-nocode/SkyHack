import { useState } from 'react'
import type { Game } from '../play/game'
import { loadScores } from '../play/scores'
import { ControlsGuide } from './controls-guide'
import { points } from './format'
import { useGameState, useMenu } from './hooks'
import { SoundToggle } from './sound-toggle'
import { Icon } from './icons'
import { Wordmark } from './wordmark'

const START_KEY = { keys: 'Enter', pad: 'A', touch: null } as const

export function TitleScreen({ game }: { game: Game }) {
  const { device } = useGameState(game)
  const [best] = useState(() => loadScores()[0])
  useMenu(game, (key) => {
    if (key === 'confirm') game.start()
  })
  const startKey = START_KEY[device]
  return (
    <main className="screen title">
      <div className="title-copy">
        <Wordmark />
        <p className="pitch">Eight riders. One road above the clouds. Knock the other seven off it.</p>
        <button type="button" className="button big" onClick={() => game.start()}>
          Ride
          {startKey && <kbd>{startKey}</kbd>}
        </button>
        <ControlsGuide device={device} />
      </div>
      <footer>
        {best && <p>Best today <strong>{points(best.score)}</strong> {best.tag}</p>}
        <SoundToggle game={game} />
        {device !== 'touch' && <a className="quiet" href="?view=leaderboard" target="_blank" rel="noreferrer"><Icon name="crowd" />Crowd screen</a>}
      </footer>
    </main>
  )
}
