import { useState, type PointerEvent } from 'react'
import { likelyDevice } from '../play/controls'
import { DARE } from '../play/dare'
import type { Game } from '../play/game'
import { loadJourney, reached } from '../play/journey'
import { loadScores } from '../play/scores'
import { PITCH } from '../play/story'
import { AREAS } from '../sim/areas'
import { clock, points } from './format'
import { useGameState, useMenu } from './hooks'
import { Icon } from './icons'
import { SoundToggle } from './sound-toggle'
import { Stops } from './stops'
import { Ticket } from './ticket/ticket'
import { useLayout } from './ticket/use-layout'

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

/** Turns the ticket a little towards a mouse. */
function lean({ pointerType, clientX, clientY, currentTarget }: PointerEvent<HTMLElement>): void {
  if (pointerType !== 'mouse') return
  currentTarget.style.setProperty('--lean-y', `${(clientX / window.innerWidth - 0.6) * 9}deg`)
  currentTarget.style.setProperty('--lean-x', `${(0.45 - clientY / window.innerHeight) * 9}deg`)
}

/** The ticket on the box with the heart: the name of the game, one sentence, and two ways in. Whoever was dared came to race. Everyone else gets the story first. */
export function TitleScreen({ game, share, starting, onRide }: Props) {
  const state = useGameState(game)
  const layout = useLayout()
  const [saved] = useState(loadJourney)
  const [best] = useState(() => loadScores()[0])
  const { device, journey, reel } = state ?? { device: likelyDevice(), journey: saved, reel: false }
  const [area, setArea] = useState(journey.area)
  /** True while the smaller end of the ticket is the one that Enter tears off. */
  const [second, setSecond] = useState(false)
  /** Only somebody who got further than the first area has a choice of where to go. Whoever was dared has other things to do first. */
  const far = !DARE && reached(journey) > 0
  const story = { onPick: () => onRide(area) }
  const race = { onPick: () => onRide(null) }
  const [main, side] = DARE
    ? [{ ...race, label: 'Ride', note: `Beat ${clock(DARE.seconds)}` }, { ...story, label: 'Story' }]
    : [{ ...story, label: 'Ride', ...(far && { note: AREAS[area].name }) }, { ...race, label: 'Quick race' }]
  const say = DARE ? <p className="rubber worn">{DARE.tag} dares you</p> : <p className="say worn">{PITCH}</p>
  const pick = (next: number) => {
    if (!far || next < 0 || next > reached(journey)) return
    game?.sound.play('uiMove')
    setSecond(false)
    setArea(next)
  }
  useMenu(game, (key) => {
    if (key === 'left') pick(area - 1)
    else if (key === 'right') pick(area + 1)
    else if (key === 'confirm') (second ? side : main).onPick()
    else if (key !== 'back') {
      game?.sound.play('uiMove')
      setSecond(!second)
    }
  })
  return (
    <main className={reel ? 'screen title reel' : 'screen title'} onPointerMove={lean}>
      <Ticket layout={layout} say={say} main={main} side={side} second={second} onLight={setSecond} printed={share} starting={starting}>
        {far && <Stops journey={journey} at={area} onPick={pick} />}
      </Ticket>
      <footer className="small-print">
        {best && <p>Best today <strong>{points(best.score)}</strong> {best.tag}</p>}
        {game && <SoundToggle game={game} />}
        {device !== 'touch' && <a className="quiet" href="#crowd" target="_blank" rel="noreferrer"><Icon name="crowd" />Crowd screen</a>}
      </footer>
    </main>
  )
}
