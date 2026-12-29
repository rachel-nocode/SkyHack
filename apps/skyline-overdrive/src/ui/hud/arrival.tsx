import type { Game } from '../../play/game'
import { AREAS } from '../../sim/areas'

/** The way in: black bars, the name of the area, and a way to get on with it. */
export function Arrival({ game, area }: { game: Game; area: number }) {
  return (
    <div className="arrival">
      <i />
      <p>
        <small>Area {area + 1} of {AREAS.length}</small>
        <strong>{AREAS[area].name}</strong>
      </p>
      <button type="button" aria-label="Skip" onClick={() => game.skipArrival()}><span>Skip</span></button>
    </div>
  )
}
