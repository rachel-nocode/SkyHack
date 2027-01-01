import type { CSSProperties, ReactNode } from 'react'
import { EYELET, TICKET } from '../../start-picture'
import { Wordmark } from '../wordmark'
import { skyline } from './bars'
import { Cord } from './cord'
import './ticket.css'
import { useBeat } from './use-beat'
import type { ScreenLayout } from './use-layout'

/** One of the two ends of the ticket that can be torn off. */
export interface Stub {
  label: string
  note?: string
  onPick: () => void
}

interface Props {
  layout: ScreenLayout
  /** Under the name of the game. */
  say: ReactNode
  main: Stub
  side: Stub
  /** True while the smaller one is the one that Enter tears off. */
  second: boolean
  onLight: (second: boolean) => void
  /** How much is printed so far, from 0 to 1. */
  printed: number
  /** True from tearing off an end early until the game is here. */
  starting: boolean
  /** What to print at the bottom instead of the skyline. */
  children?: ReactNode
}

const BARS = { wide: [464, 104], tall: [296, 44] } as const
const SKYLINES = { wide: skyline(...BARS.wide), tall: skyline(...BARS.tall) }

/** A paper ticket on a cord: the name of the game, one sentence, and two ends to tear off. It hangs from the box with the heart, and is lit by it. */
export function Ticket({ layout, say, main, side, second, onLight, printed, starting, children }: Props) {
  const { shape, ticket: { x, y, unit }, screen } = layout
  const beat = useBeat()
  const style = {
    ...beat,
    '--u': `${unit * screen}px`, '--wide': TICKET[shape].wide, '--high': TICKET[shape].high, '--hole-x': EYELET[shape].x, '--hole-y': EYELET[shape].y,
    '--printed': printed,
    '--x': `${x * screen}px`, '--y': `${y * screen}px`,
  } as CSSProperties
  const [wide, high] = BARS[shape]
  return (
    <>
      <div className={`ticket paper ${shape}${starting ? ' starting' : ''}`} style={style}>
        <div className="sway">
          <div className="lean">
            <i className="shade" />
            <div className="card">
              <i className="warmth" />
              <i className="eyelet" />
              <div className="print">
                <Wordmark />
                {say}
                <div className="foot worn">
                  {children || <svg viewBox={`0 0 ${wide} ${high}`} preserveAspectRatio="none" aria-hidden="true"><path d={SKYLINES[shape]} /></svg>}
                </div>
              </div>
            </div>
            <Tear kind="ride" lit={!second} stub={main} disabled={starting} onLight={() => onLight(false)} />
            <Tear kind="quick" lit={second} stub={side} disabled={starting} onLight={() => onLight(true)} />
          </div>
        </div>
      </div>
      <Cord {...layout} />
    </>
  )
}

function Tear({ kind, lit, disabled, onLight, stub: { label, note, onPick } }: { kind: string; lit: boolean; disabled: boolean; onLight: () => void; stub: Stub }) {
  return (
    <button type="button" className={`stub ${kind}${lit ? ' lit' : ''}`} disabled={disabled} onPointerEnter={onLight} onFocus={onLight} onClick={onPick}>
      <span>
        <b>{label}</b>
        {note && <small>{note}</small>}
      </span>
    </button>
  )
}
