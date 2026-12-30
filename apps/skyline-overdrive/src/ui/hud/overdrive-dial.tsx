import type { Device } from '../../play/controls'
import type { Game } from '../../play/game'
import { Keys } from '../controls-guide'
import { Icon } from '../icons'
import { useOverdrive } from './use-overdrive'

/** A flame inside a ring that fills with style. Once it is full, the flame makes room for the key that sets it off. */
export function OverdriveDial({ game, device }: { game: Game; device: Device }) {
  const dial = useOverdrive<HTMLDivElement>(game)
  return (
    <div className="overdrive ring dial" ref={dial}>
      <Icon name="flame" />
      <Keys device={device} action="overdrive" />
    </div>
  )
}
