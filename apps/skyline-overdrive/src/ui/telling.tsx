import type { CSSProperties } from 'react'
import { SPEAKERS, type Line } from '../play/story'

/** A page of the story. Lines that are still to come already have their place, so nothing jumps. */
export function Telling({ lines, shown }: { lines: readonly Line[]; shown: number }) {
  return (
    <div className="telling" aria-live="polite">
      {lines.map(({ who, text }, i) => (
        <p key={text} className={i < shown ? 'told' : ''} aria-hidden={i >= shown} style={who && ({ '--tone': SPEAKERS[who].tone } as CSSProperties)}>
          {who && <strong>{SPEAKERS[who].name}</strong>}
          {text}
        </p>
      ))}
    </div>
  )
}
