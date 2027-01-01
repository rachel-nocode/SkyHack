export type Spot = [x: number, y: number]

/** A curve from the first spot to the last one. The two in the middle pull it their way. */
export type Curve = [Spot, Spot, Spot, Spot]

export const asPath = ([from, ...rest]: Curve) => `M${from}C${rest.join(' ')}`

/** A spot on a curve, `t` from 0 to 1, and the way the curve goes there. */
function along([a, b, c, d]: Curve, t: number): { x: number; y: number; angle: number } {
  const u = 1 - t
  const [x, y] = [0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k])
  const [dx, dy] = [0, 1].map((k) => u * u * (b[k] - a[k]) + 2 * u * t * (c[k] - b[k]) + t * t * (d[k] - c[k]))
  return { x, y, angle: Math.atan2(dy, dx) }
}

/** How far a strand leans, in radians away from the way the cord goes. */
const LEAN = 0.72

/** The strands of a twisted cord that follows a curve: short strokes that lean, one behind the other, `apart` from each other. */
export function strands(curve: Curve, thick: number, apart: number): string {
  const STEPS = 240
  let path = ''
  let walked = apart / 2
  let last = along(curve, 0)
  for (let i = 1; i <= STEPS; i += 1) {
    const here = along(curve, i / STEPS)
    walked += Math.hypot(here.x - last.x, here.y - last.y)
    last = here
    if (walked < apart) continue
    walked -= apart
    const reach = thick / 2 / Math.sin(LEAN)
    const [dx, dy] = [Math.cos(here.angle - LEAN) * reach, Math.sin(here.angle - LEAN) * reach]
    path += `M${[here.x - dx, here.y - dy, here.x + dx, here.y + dy].map((v) => v.toFixed(1)).join(' ')}`
  }
  return path
}
