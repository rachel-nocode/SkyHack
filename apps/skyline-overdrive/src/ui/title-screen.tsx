import { useState } from 'react'
import type { Game } from '../play/game'
import { reached } from '../play/journey'
import { loadScores } from '../play/scores'
import { ControlsGuide } from './controls-guide'
import { points } from './format'
import { useGameState, useMenu } from './hooks'
import { Icon } from './icons'
import { SoundToggle } from './sound-toggle'
import { Stops } from './stops'
import { Wordmark } from './wordmark'

export function TitleScreen({ game }: { game: Game }) {
  const { device, journey } = useGameState(game)
  const [best] = useState(() => loadScores()[0])
  const [area, setArea] = useState(journey.area)
  const [quick, setQuick] = useState(false)
  const ride = () => void game.travel(area)
  const race = () => void game.quickRace()
  const pick = (next: number) => {
    if (next < 0 || next > reached(journey)) return
    game.sound.play('uiMove')
    setQuick(false)
    setArea(next)
  }
  useMenu(game, (key) => {
    if (key === 'left') pick(area - 1)
    else if (key === 'right') pick(area + 1)
    else if (key === 'confirm') (quick ? race : ride)()
    else if (key !== 'back') {
      game.sound.play('uiMove')
      setQuick(!quick)
    }
  })
  return (
    <main className="screen title">
      <div className="title-copy">
        <Wordmark />
        <p className="pitch">Get the box to the hospital before sunrise. A whole gang wants it back.</p>
        <Stops journey={journey} at={area} onPick={pick} />
        <div className="title-rides">
          <button type="button" className={quick ? 'button big plain' : 'button big'} onPointerEnter={() => setQuick(false)} onClick={ride}>Ride</button>
          <button type="button" className={quick ? 'button side' : 'button side plain'} onPointerEnter={() => setQuick(true)} onClick={race}>
            Quick race
            <small>80 seconds, for the board</small>
          </button>
        </div>
        <ControlsGuide device={device} />
      </div>
      <footer>
        {best && <p>Best today <strong>{points(best.score)}</strong> {best.tag}</p>}
        <SoundToggle game={game} />
        {device !== 'touch' && <a className="quiet" href="#crowd" target="_blank" rel="noreferrer"><Icon name="crowd" />Crowd screen</a>}
      </footer>
    </main>
  )
}
