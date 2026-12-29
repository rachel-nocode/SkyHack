import type { Line } from '../play/story'
import { Said } from './said'

/** A page of the story. Lines that are still to come already have their place, so nothing jumps. */
export function Telling({ lines, shown }: { lines: readonly Line[]; shown: number }) {
  return (
    <div className="telling" aria-live="polite">
      {lines.map((line, i) => <Said key={line.text} line={line} className={i < shown ? 'told' : ''} aria-hidden={i >= shown} />)}
    </div>
  )
}
