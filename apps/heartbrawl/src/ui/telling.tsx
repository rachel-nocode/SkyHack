import type { Line } from '../play/story'
import { Said } from './said'

/** A page of the story, one strip of paper for every line. Those still to come already have their place, so nothing jumps. */
export function Telling({ lines, shown }: { lines: readonly Line[]; shown: number }) {
  return (
    <div className="telling" aria-live="polite">
      {lines.map((line, i) => <Said key={line.text} line={line} className={i < shown ? 'paper strip told' : 'paper strip'} aria-hidden={i >= shown} />)}
    </div>
  )
}
