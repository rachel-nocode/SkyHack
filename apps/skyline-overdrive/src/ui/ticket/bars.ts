import { Rng } from '../../sim/rng'

const BARS = [2, 2, 3, 4, 6]
const GAPS = [2, 2, 3, 4]

/** The bars on the ticket: they stand like the towers of a city, with one heartbeat in the middle. An outline for an SVG of this size. */
export function skyline(wide: number, high: number, seed = 7): string {
  const rng = new Rng(seed)
  let path = ''
  let tall = 0
  let tower = 0
  for (let x = 0; ;) {
    if (tower <= 0) {
      const off = Math.abs(x / wide - 0.5)
      tower = rng.range(12, 46)
      tall = off < 0.035 ? 1 : 0.22 + rng.range(0, 0.62) * (1 - off * 0.5)
    }
    const bar = rng.pick(BARS)
    if (x + bar > wide) return path
    path += `M${x} ${high}v${-Math.round(tall * high)}h${bar}V${high}z`
    const step = bar + rng.pick(GAPS)
    x += step
    tower -= step
  }
}
