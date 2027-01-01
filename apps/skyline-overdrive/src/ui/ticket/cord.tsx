import { EYELET, type Shape } from '../../start-picture'
import type { ScreenLayout } from './use-layout'

interface Tie {
  /** From the middle of the heart to where it is tied, in widths of the box. */
  knot: [number, number]
  /** How it leaves the knot, and how it comes in to the eyelet, in units of the ticket. */
  leaves: [number, number]
  comes: [number, number]
  thick: number
  /** The part around the lamp on the box, and the loose end, in units of the ticket from the knot. Nothing where the box itself hides them. */
  loop: string
}

const TIES: Record<Shape, Tie> = {
  wide: { knot: [0.352, -0.144], leaves: [44, 34], comes: [-90, -19], thick: 5.5, loop: 'M0 0C-9 -8 -8 -30 2 -31M0 0C-7 6 -13 16 -12 27' },
  tall: { knot: [0.19, 0.24], leaves: [10, 36], comes: [23, -19], thick: 4, loop: '' },
}

/** A twisted cord from the box to the ticket. */
export function Cord({ shape, heart, box, ticket, screen }: ScreenLayout) {
  const { knot, leaves, comes, thick, loop } = TIES[shape]
  const hole = EYELET[shape]
  const unit = ticket.unit * screen
  const x = (heart.x + knot[0] * box) * screen
  const y = (heart.y + knot[1] * box) * screen
  /** The eyelet, from the knot. */
  const to = [(ticket.x * screen - x) / unit + hole.x, (ticket.y * screen - y) / unit + hole.y]
  const path = `${loop}M0 0C${leaves} ${to[0] + comes[0]},${to[1] + comes[1]} ${to}`
  return (
    <svg className="cord" aria-hidden="true" fill="none" strokeLinecap="round" strokeWidth={thick} style={{ transformOrigin: `${x}px ${y}px` }}>
      <g transform={`translate(${x} ${y}) scale(${unit})`}>
        <path d={path} stroke="#04080c" opacity="0.45" transform={`translate(${thick * 0.8} ${thick * 1.6})`} />
        <path d={path} stroke="#e7dcc2" />
        <path d={path} stroke="#8f8468" strokeLinecap="butt" strokeDasharray={`${thick * 0.45} ${thick * 0.9}`} />
        {loop && <circle r={thick * 0.95} fill="#e7dcc2" stroke="#8f8468" strokeWidth={thick * 0.3} />}
      </g>
    </svg>
  )
}
