import { useState } from 'react'
import { likelyDevice } from '../play/controls'
import { DARE } from '../play/dare'
import type { Game } from '../play/game'
import { loadJourney, reached } from '../play/journey'
import { loadScores } from '../play/scores'
import { PITCH } from '../play/story'
import { ControlsGuide } from './controls-guide'
import { clock, points } from './format'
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

/** The name of the game, one sentence, and two ways in. Whoever was dared came to race. Everyone else gets the story first. */
export function TitleScreen({ game, share, starting, onRide }: Props) {
  const state = useGameState(game)
  const [saved] = useState(loadJourney)
  const [best] = useState(() => loadScores()[0])
  const { device, journey } = state ?? { device: likelyDevice(), journey: saved }
  const [area, setArea] = useState(journey.area)
  /** True while the smaller of the two buttons is the one that Enter presses. */
  const [second, setSecond] = useState(false)
  const touch = device === 'touch'
  const [main, side] = DARE
    ? [{ to: null, label: `Race ${DARE.tag}` }, { to: area, label: 'Story', note: 'Deliver the heart' }]
    : [{ to: area, label: 'Ride' }, { to: null, label: 'Quick race', note: '80 seconds' }]
  const pick = (next: number) => {
    if (next < 0 || next > reached(journey)) return
    game?.sound.play('uiMove')
    setSecond(DARE !== null)
    setArea(next)
  }
  useMenu(game, (key) => {
    if (key === 'left') pick(area - 1)
    else if (key === 'right') pick(area + 1)
    else if (key === 'confirm') onRide((second ? side : main).to)
    else if (key !== 'back') {
      game?.sound.play('uiMove')
      setSecond(!second)
    }
  })
  return (
    <main className="screen title">
      <div className="title-copy">
        <Wordmark />
        <p className="pitch">{DARE ? <><strong>{DARE.tag}</strong> dares you. Beat <strong>{clock(DARE.seconds)}</strong>.</> : PITCH}</p>
        {reached(journey) > 0 && <Stops journey={journey} at={area} onPick={pick} />}
        <div className="title-rides">
          <button type="button" className={`button big${starting ? ' filling' : second ? ' plain' : ''}`} disabled={starting} onPointerEnter={() => setSecond(false)} onClick={() => onRide(main.to)}>
            {starting && <i style={{ transform: `scaleX(${share})` }} />}
            <span>{starting ? 'Starting' : main.label}</span>
          </button>
          <button type="button" className={second ? 'button side' : 'button side plain'} disabled={starting} onPointerEnter={() => setSecond(true)} onClick={() => onRide(side.to)}>
            {side.label}
            <small>{side.note}</small>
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
