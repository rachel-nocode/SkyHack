import { reached, type Journey } from '../play/journey'
import { AREAS } from '../sim/areas'

/** The way to the hospital: five areas on one line, with the rank for each one that is behind you. */
export function Stops({ journey, at, onPick }: { journey: Journey; at: number; onPick?: (area: number) => void }) {
  const open = reached(journey)
  return (
    <ol className="stops">
      {AREAS.map(({ id, name }, i) => {
        const rank = journey.cleared[i]?.rank
        const kind = `${rank ? 'done' : i > open ? 'shut' : ''}${i === at ? ' here' : ''}`
        const mark = <b>{rank ?? i + 1}</b>
        return (
          <li key={id} className={kind} aria-current={i === at ? 'step' : undefined}>
            {onPick ? <button type="button" disabled={i > open} onClick={() => onPick(i)}>{mark}{name}</button> : <span>{mark}{name}</span>}
          </li>
        )
      })}
    </ol>
  )
}
