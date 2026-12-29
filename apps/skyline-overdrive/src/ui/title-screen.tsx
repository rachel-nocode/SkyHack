import { useState } from 'react'
import { likelyDevice } from '../play/controls'
import type { Game } from '../play/game'
import { loadJourney, reached } from '../play/journey'
import { loadScores } from '../play/scores'
import { PITCH } from '../play/story'
import { ControlsGuide } from './controls-guide'
import { points } from './format'
import { useGameState, useMenu } from './hooks'
import { Icon } from './icons'
import { SoundToggle } from './sound-toggle'
import { Stops } from './stops'
import { Wordmark } from './wordmark'

interface Props {
  /** Null while it is still on its way. The screen looks the same, and rides can be picked already. */
  game: Game | null
  /** How much of it has arrived, from 0 to 1. */
  share: number
  /** True from picking a ride early until the game is here to start it. */
  starting: boolean
  /** Off to an area of the story, or to the quick race when that is null. */
  onRide: (area: number | null) => void
}

/** The name of the game, one sentence, and a way in. */
export function TitleScreen({ game, share, starting, onRide }: Props) {
  const state = useGameState(game)
  const [saved] = useState(loadJourney)
  const [best] = useState(() => loadScores()[0])
  const { device, journey } = state ?? { device: likelyDevice(), journey: saved }
  const [area, setArea] = useState(journey.area)
  const [quick, setQuick] = useState(false)
  const touch = device === 'touch'
  const pick = (next: number) => {
    if (next < 0 || next > reached(journey)) return
    game?.sound.play('uiMove')
    setQuick(false)
    setArea(next)
  }
  useMenu(game, (key) => {
    if (key === 'left') pick(area - 1)
    else if (key === 'right') pick(area + 1)
    else if (key === 'confirm') onRide(quick ? null : area)
    else if (key !== 'back') {
      game?.sound.play('uiMove')
      setQuick(!quick)
    }
  })
  return (
    <main className="screen title">
      <div className="title-copy">
        <Wordmark />
        <p className="pitch">{PITCH}</p>
        {reached(journey) > 0 && <Stops journey={journey} at={area} onPick={pick} />}
        <div className="title-rides">
          <button type="button" className={`button big${starting ? ' filling' : quick ? ' plain' : ''}`} disabled={starting} onPointerEnter={() => setQuick(false)} onClick={() => onRide(area)}>
            {starting && <i style={{ transform: `scaleX(${share})` }} />}
            <span>{starting ? 'Starting' : 'Ride'}</span>
          </button>
          <button type="button" className={quick ? 'button side' : 'button side plain'} disabled={starting} onPointerEnter={() => setQuick(true)} onClick={() => onRide(null)}>
            Quick race
            <small>80 seconds</small>
          </button>
        </div>
        {/* On a touch screen, the ride itself shows where the thumbs go. */}
        {!touch && <ControlsGuide device={device} />}
      </div>
      <footer>
        {best && <p>Best today <strong>{points(best.score)}</strong> {best.tag}</p>}
        {game && <SoundToggle game={game} />}
        {!touch && <a className="quiet" href="#crowd" target="_blank" rel="noreferrer"><Icon name="crowd" />Crowd screen</a>}
      </footer>
    </main>
  )
}
