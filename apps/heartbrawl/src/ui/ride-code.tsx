import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { qrCode } from './qr'

/** Light squares all around the code, so that a camera can tell where it begins. */
const BORDER = 4

/** A square code that takes a phone straight to a link, and a few words on why to scan it. */
export function RideCode({ link, children }: { link: string; children: ReactNode }) {
  const { path, size } = useMemo(() => outline(qrCode(link)), [link])
  return (
    <figure className="ride-code paper">
      <svg viewBox={`0 0 ${size} ${size}`} style={{ '--squares': size } as CSSProperties} shapeRendering="crispEdges" aria-hidden="true">
        <path d={path} />
      </svg>
      <figcaption>{children}</figcaption>
    </figure>
  )
}

/** All the dark squares in one shape. Squares next to each other become one long box, so there are no gaps between them. */
function outline(rows: ReadonlyArray<readonly boolean[]>): { path: string; size: number } {
  const boxes = rows.flatMap((row, y) => row.flatMap((dark, x) => {
    if (!dark || row[x - 1]) return []
    const end = row.indexOf(false, x)
    return `M${x + BORDER} ${y + BORDER}h${(end < 0 ? row.length : end) - x}v1H${x + BORDER}z`
  }))
  return { path: boxes.join(''), size: rows.length + BORDER * 2 }
}
