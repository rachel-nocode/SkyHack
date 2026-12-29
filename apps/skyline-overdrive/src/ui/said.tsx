import type { ComponentProps, CSSProperties } from 'react'
import { SPEAKERS, type Line } from '../play/story'

/** A line from the story, with the name of whoever says it in front. */
export function Said({ line: { who, text }, ...rest }: { line: Line } & ComponentProps<'p'>) {
  return (
    <p {...rest} style={who && ({ '--tone': SPEAKERS[who].tone } as CSSProperties)}>
      {who && <strong className="who">{SPEAKERS[who].name}</strong>}
      {text}
    </p>
  )
}
