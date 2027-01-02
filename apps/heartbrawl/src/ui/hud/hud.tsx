import { useRef } from 'react'
import type { Game } from '../../play/game'
import { useFrame, useGameState } from '../hooks'
import { Armour } from './armour'
import { BossBar } from './boss-bar'
import { Callouts, Countdown, Feed } from './callouts'
import { Coach } from './coach'
import { EdgeWarning } from './edges'
import { Lead } from './lead'
import { Offer } from './offer'
import { OverdriveDial } from './overdrive-dial'
import { PauseButton } from './pause-button'
import { Plates } from './plates'
import { RadioLine } from './radio-line'
import { Route } from './route'
import { Score } from './score'
import { Speed } from './speed'
import { Standing } from './standing'
import { StoryPanel } from './story-panel'
import { TouchControls } from './touch-controls'

/**
 * 'launch' is the flight from the start screen down to the bike. 'onwards' is the way from a gate to the next road:
 * the ride goes on, but there is nobody to fight.
 */
const phaseOf = ({ race, state, takingOff }: Game) => {
  if (takingOff) return 'launch'
  return state.screen === 'passage' || (race.phase === 'finished' && race.riding) ? 'onwards' : race.phase
}

/** Everything on screen during a ride. */
export function Hud({ game }: { game: Game }) {
  const { device, paused, area } = useGameState(game)
  const root = useRef<HTMLDivElement>(null)
  // Written to attributes, so React's own class names stay out of the way.
  useFrame(game, () => {
    const { current } = root
    if (!current) return
    const phase = phaseOf(game)
    if (current.dataset.phase !== phase) current.dataset.phase = phase
    current.toggleAttribute('data-watching', game.race.takedown !== null)
  })
  const story = area !== null
  return (
    <div className={`hud hud-${device}${story ? ' hud-story' : ''}${paused ? ' away' : ''}`} data-phase={phaseOf(game)} ref={root}>
      <Plates game={game} display={root} />
      <EdgeWarning game={game} />
      <div className="hud-left">
        {story ? <StoryPanel game={game} /> : <Standing game={game} />}
        <Armour game={game} />
      </div>
      <div className="hud-top">
        <Route game={game} />
        {story && <BossBar game={game} />}
      </div>
      {story && <Offer game={game} />}
      <div className="hud-right">
        <Score game={game} />
        <Lead game={game} />
        <Feed game={game} />
        <div className="dash">
          {device !== 'touch' && <OverdriveDial game={game} device={device} />}
          <Speed game={game} />
        </div>
      </div>
      <Callouts game={game} />
      {!story && <Countdown game={game} />}
      <div className="hud-talk">
        <Coach game={game} />
        {story && <RadioLine game={game} />}
      </div>
      {device === 'touch' && <TouchControls game={game} />}
      <PauseButton game={game} device={device} />
    </div>
  )
}
