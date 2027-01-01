import type { Device } from '../../play/controls'
import type { Game } from '../../play/game'
import { Keys } from '../controls-guide'
import { Icon } from '../icons'

/** Works on touch, not on a click: phones only make a click out of a finger that is alone on the glass, and here it hardly ever is. */
export function PauseButton({ game, device }: { game: Game; device: Device }) {
  return (
    <button type="button" className="pause-button" aria-label="Pause" tabIndex={-1} onPointerDown={() => game.pause(true)}>
      <span className="pad"><Icon name="pause" /></span>
      <Keys device={device} action="pause" />
    </button>
  )
}
