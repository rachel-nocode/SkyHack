import type { CSSProperties } from 'react'
import { toneOf } from '../power-icons'
import { POWERS, type PowerId } from '../sim/powers'
import { PowerIcon } from './icons'

/** What the rider picked at the gates so far, and what it does. */
export function PowerList({ powers }: { powers: readonly PowerId[] }) {
  return (
    <ul className="power-list">
      {powers.map((id) => (
        <li key={id} style={{ '--tone': toneOf(id) } as CSSProperties}>
          <b><PowerIcon id={id} /></b>
          <strong>{POWERS[id].name}</strong>
          <span>{POWERS[id].note}</span>
        </li>
      ))}
    </ul>
  )
}
