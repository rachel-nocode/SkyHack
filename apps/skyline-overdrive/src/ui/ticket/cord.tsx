import { EYELET, type Shape } from '../../start-picture'
import { asPath, strands, type Curve, type Spot } from './strands'
import type { ScreenLayout } from './use-layout'

interface Tie {
  /** From the middle of the heart to where it is tied, in widths of the box. */
  knot: Spot
  /** How it leaves the knot, and how it comes in to the eyelet, in units of the ticket. */
  leaves: Spot
  comes: Spot
  thick: number
  /** The loose end, the loop around the lamp on the box, and two turns that make the knot, in units of the ticket from there. Nothing where the box itself hides them. */
  ends: Curve[]
}

const TIES: Record<Shape, Tie> = {
  wide: {
    knot: [0.352, -0.144], leaves: [44, 34], comes: [-90, -19], thick: 5.5,
    ends: [
      [[-2, 4], [-9, 9], [-13, 17], [-11, 28]],
      [[0, 0], [-13, -10], [-2, -36], [6, -16]],
      [[-7, 1], [-4, -3], [4, -3], [7, 1]],
      [[-6, 6], [-3, 2], [5, 2], [8, 6]],
    ],
  },
  tall: { knot: [0.19, 0.24], leaves: [10, 36], comes: [23, -19], thick: 4, ends: [] },
}

const moved = ([x, y]: Spot, by: Spot): Spot => [x + by[0], y + by[1]]

/** One length of twisted cord. */
function Piece({ curve, thick }: { curve: Curve; thick: number }) {
  return (
    <>
      <path d={asPath(curve)} stroke="#8d7d58" strokeWidth={thick * 1.1} strokeLinecap="butt" />
      <path d={strands(curve, thick * 0.72, thick * 0.78)} stroke="#f1e8d2" strokeWidth={thick * 0.5} />
    </>
  )
}

/** A twisted cord from the box to the ticket. */
export function Cord({ shape, heart, box, ticket, screen }: ScreenLayout) {
  const { knot, leaves, comes, thick, ends } = TIES[shape]
  const hole = EYELET[shape]
  const unit = ticket.unit * screen
  const x = (heart.x + knot[0] * box) * screen
  const y = (heart.y + knot[1] * box) * screen
  /** The eyelet, from the knot. */
  const to: Spot = [(ticket.x * screen - x) / unit + hole.x, (ticket.y * screen - y) / unit + hole.y]
  const cord: Curve = [[0, 0], leaves, moved(to, comes), to]
  const [from, out, back] = cord.map((spot) => moved(spot, [thick * 0.8, thick * 1.6]))
  return (
    <svg className="cord" aria-hidden="true" fill="none" strokeLinecap="round" style={{ transformOrigin: `${x}px ${y}px` }}>
      <g transform={`translate(${x} ${y}) scale(${unit})`}>
        {/* Its shadow comes closer to it where it goes through the paper. */}
        <path d={asPath([from, out, back, to])} stroke="#04080c" strokeWidth={thick} opacity="0.4" />
        {[cord, ...ends].map((curve, i) => <Piece key={i} curve={curve} thick={thick} />)}
      </g>
    </svg>
  )
}
