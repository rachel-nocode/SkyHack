const F2 = 0.5 * (Math.sqrt(3) - 1)
const G2 = (3 - Math.sqrt(3)) / 6

const GRAD2 = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
]

function fadeHash(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return (n ^ (n >>> 16)) >>> 0
}

export function simplex2(x: number, y: number, seed = 1): number {
  const s = (x + y) * F2
  const i = Math.floor(x + s)
  const j = Math.floor(y + s)
  const t = (i + j) * G2
  const x0 = x - (i - t)
  const y0 = y - (j - t)
  const i1 = x0 > y0 ? 1 : 0
  const j1 = x0 > y0 ? 0 : 1
  const x1 = x0 - i1 + G2
  const y1 = y0 - j1 + G2
  const x2 = x0 - 1 + 2 * G2
  const y2 = y0 - 1 + 2 * G2

  let n0 = 0
  let n1 = 0
  let n2 = 0
  let t0 = 0.5 - x0 * x0 - y0 * y0
  if (t0 >= 0) {
    const g = GRAD2[fadeHash(i, j, seed) & 7]
    t0 *= t0
    n0 = t0 * t0 * (g[0] * x0 + g[1] * y0)
  }
  let t1 = 0.5 - x1 * x1 - y1 * y1
  if (t1 >= 0) {
    const g = GRAD2[fadeHash(i + i1, j + j1, seed) & 7]
    t1 *= t1
    n1 = t1 * t1 * (g[0] * x1 + g[1] * y1)
  }
  let t2 = 0.5 - x2 * x2 - y2 * y2
  if (t2 >= 0) {
    const g = GRAD2[fadeHash(i + 1, j + 1, seed) & 7]
    t2 *= t2
    n2 = t2 * t2 * (g[0] * x2 + g[1] * y2)
  }
  return 70 * (n0 + n1 + n2)
}

export function fbm2(x: number, y: number, octaves = 5, seed = 1): number {
  let value = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i += 1) {
    value += amp * simplex2(x * freq, y * freq, seed + i * 19)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return value / norm
}

export function ridged2(x: number, y: number, octaves = 4, seed = 7): number {
  let value = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i += 1) {
    const n = 1 - Math.abs(simplex2(x * freq, y * freq, seed + i * 13))
    value += n * n * amp
    amp *= 0.5
    freq *= 2
  }
  return value
}
