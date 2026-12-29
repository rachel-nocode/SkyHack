import * as THREE from 'three'
import { lerp, TAU } from '../sim/math'
import { Modeler, type Slice } from './modeling'

/**
 * The motorcycle, in metres, standing at the origin and facing -Z.
 * Split into four pieces that move on their own: body, steering, front wheel, rear wheel.
 */

export const PAINT = 0
export const ACCENT = 1
export const RUBBER = 2
export const STEEL = 3
export const GOLD = 4
export const TAIL = 5
export const LAMP = 6
export const HEAT = 7

/** Palette for a bike: paint and accent change, the rest are the same metals and lights. */
export function bikeColors(paint: string, accent: string): string[] {
  return [paint, accent, '#101215', '#a9b0b6', '#c08a3a', '#ff2414', '#fff3dc', '#ff7a22']
}

export const FRONT_AXLE = new THREE.Vector3(0, 0.3, -0.71)
export const REAR_AXLE = new THREE.Vector3(0, 0.318, 0.7)
export const STEER_TOP = new THREE.Vector3(0, 0.94, -0.4)
/** The line the front end turns around. */
export const STEER_AXIS = STEER_TOP.clone().sub(FRONT_AXLE).normalize()

/** Where a rider's hands and feet go. */
export const GRIP = new THREE.Vector3(0.34, 0.93, -0.345)
export const PEG = new THREE.Vector3(0.2, 0.4, 0.34)
export const SEAT = new THREE.Vector3(0, 0.86, 0.3)
/** Ends of the two exhausts, where flames come from. */
export const EXHAUSTS = [new THREE.Vector3(0.085, 0.76, 1.03), new THREE.Vector3(-0.085, 0.76, 1.03)] as const

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const slices = (rows: Array<[z: number, y: number, halfWidth: number, halfHeight: number]>, square: number, taper = 0): Slice[] =>
  rows.map(([z, y, halfWidth, halfHeight]) => ({ z, y, halfWidth, halfHeight, square, taper }))

/** The rounded part of a tyre that meets the road. `lean` runs from 0 in the middle to 1 at the shoulder. */
const crownAt = (radius: number, halfWidth: number, lean: number): [number, number] => {
  const angle = lean * 1.25
  return [radius - 0.055 + Math.cos(angle) * 0.055, Math.sin(angle) * halfWidth]
}

function wheel(radius: number, width: number, front: boolean, detail: number): THREE.BufferGeometry {
  const m = new Modeler(detail)
  const w = width / 2
  // Tyre: a round crown for leaning on, then the sidewall down into the rim.
  const crown = Array.from({ length: 9 }, (_, i) => crownAt(radius, w, i / 4 - 1))
  m.paint(RUBBER, 0.78, 0).spin([[radius * 0.69, -w * 0.6], [radius * 0.77, -w * 0.97], ...crown, [radius * 0.77, w * 0.97], [radius * 0.69, w * 0.6]], 36)
  const rim = radius * 0.72
  m.paint(ACCENT, 0.32, 0.55).spin([[rim - 0.004, -w * 0.82], [rim + 0.014, -w * 0.8], [rim - 0.022, -w * 0.36], [rim - 0.022, w * 0.36], [rim + 0.014, w * 0.8], [rim - 0.004, w * 0.82]], 36)
  m.paint(STEEL, 0.4, 0.85).spin([[0.001, -w * 0.85], [0.045, -w * 0.85], [0.05, -w * 0.5], [0.05, w * 0.5], [0.045, w * 0.85], [0.001, w * 0.85]], 14)
  // Brake discs.
  const disc = front ? 0.155 : 0.11
  m.paint(STEEL, 0.24, 1)
  for (const x of front ? [-w * 0.92, w * 0.92] : [w * 0.86]) {
    m.spin([[disc * 0.62, x - 0.003], [disc, x - 0.003], [disc, x + 0.003], [disc * 0.62, x + 0.003], [disc * 0.62, x - 0.003]], 28)
  }
  return m.build()
}

const NOSE: Slice[] = [
  { z: -1.02, y: 0.71, halfWidth: 0.02, halfHeight: 0.012, square: 2.2 },
  { z: -0.97, y: 0.735, halfWidth: 0.1, halfHeight: 0.045, square: 3, taper: 0.2 },
  { z: -0.88, y: 0.775, halfWidth: 0.16, halfHeight: 0.085, square: 3.4, taper: 0.3 },
  { z: -0.76, y: 0.82, halfWidth: 0.2, halfHeight: 0.125, square: 3.6, taper: 0.34 },
  { z: -0.62, y: 0.86, halfWidth: 0.222, halfHeight: 0.15, square: 3.6, taper: 0.36 },
  { z: -0.48, y: 0.885, halfWidth: 0.212, halfHeight: 0.13, square: 3.4, taper: 0.34 },
]

/** Finds the front of the nose at (x, y), so lights and graphics can lie on its surface. */
function noseDepth(x: number, y: number): number {
  for (let step = 0; step < 120; step += 1) {
    const z = NOSE[0].z + step * 0.0045
    const next = NOSE.findIndex((slice) => slice.z >= z)
    if (next < 0) break
    const b = NOSE[next]
    const a = NOSE[Math.max(0, next - 1)]
    const t = a === b ? 0 : (z - a.z) / (b.z - a.z)
    const mid = (key: 'y' | 'halfWidth' | 'halfHeight' | 'square') => lerp(a[key] ?? 2, b[key] ?? 2, t)
    const up = (y - mid('y')) / mid('halfHeight')
    if (Math.abs(up) >= 1) continue
    const reach = mid('halfWidth') * (1 - lerp(a.taper ?? 0, b.taper ?? 0, t) * up)
    if (Math.abs(x / reach) ** mid('square') + Math.abs(up) ** mid('square') <= 1) return z
  }
  return NOSE[NOSE.length - 1].z
}

type Point = [x: number, y: number]

/** A patch laid over the nose between two edges seen from the front. */
function onNose(low: [Point, Point], high: [Point, Point], lift: number): THREE.Vector3[][] {
  const along = ([a, b]: [Point, Point], t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
  return Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 9 }, (_, j) => {
      const [x0, y0] = along(low, j / 8)
      const [x1, y1] = along(high, j / 8)
      const x = lerp(x0, x1, i / 3)
      const y = lerp(y0, y1, i / 3)
      return v(x, y, noseDepth(x, y) - lift)
    }).reverse())
}

/** The part of a wheel you can see turning: five split spokes and the tread. */
function spokes(radius: number, width: number, detail: number): THREE.BufferGeometry {
  const m = new Modeler(detail)
  const w = width / 2
  const rim = radius * 0.72
  for (let i = 0; i < 5; i += 1) {
    m.place([0, 0, 0], [(i / 5) * TAU, 0, 0], () => {
      m.paint(RUBBER, 0.35, 0.75)
      for (const spread of [-0.045, 0.045]) m.rod([0.01, 0.035, spread * 0.35], [0, rim - 0.012, spread], [0.022, 0.014], 7)
    })
  }
  // Tread: slanted cuts that lie on the curve of the tyre, so the outline stays round.
  m.paint(RUBBER, 0.95, 0)
  const cuts = 22
  for (let i = 0; i < cuts; i += 1) {
    const side = i % 2 ? 1 : -1
    m.grid(Array.from({ length: 6 }, (_, j) => {
      const [r, x] = crownAt(radius + 0.0008, w, side * (0.08 + j * 0.15))
      const angle = (i / cuts) * TAU + j * 0.035
      return [-0.02, 0.02].map((half) => v(x, Math.sin(angle + half * side) * r, Math.cos(angle + half * side) * r))
    }))
  }
  return m.build()
}

/** Stands in for the spokes when they turn too fast to see. */
function spokeBlur(radius: number, detail: number): THREE.BufferGeometry {
  const m = new Modeler(detail)
  const rim = radius * 0.72
  m.paint(RUBBER, 0.5, 0.75)
  m.spin([[0.04, 0.012], [rim * 0.6, 0.016], [rim - 0.01, 0.008]], 30)
  m.spin([[rim - 0.01, -0.008], [rim * 0.6, -0.016], [0.04, -0.012]], 30)
  return m.build()
}

/** Everything that turns with the handlebars, drawn around the front axle's resting place. */
function steering(detail: number): THREE.BufferGeometry {
  const m = new Modeler(detail)
  m.mirror(() => {
    // Gold upside-down forks.
    m.paint(STEEL, 0.2, 1).rod([0.1, 0.3, -0.71], [0.1, 0.56, -0.584], 0.021, 12)
    m.paint(GOLD, 0.3, 0.9).rod([0.1, 0.52, -0.604], [0.1, 0.93, -0.405], 0.029, 12)
    m.paint(STEEL, 0.35, 0.85).move(0.1, 0.3, -0.7, () => m.box(0.05, 0.09, 0.075))
    m.paint(GOLD, 0.35, 0.8).place([0.083, 0.4, -0.58], [-0.5, 0, 0], () => m.box(0.05, 0.12, 0.05))
    // Clip-on bars, grips and levers.
    m.paint(STEEL, 0.35, 0.8).rod([0.1, 0.92, -0.41], [0.2, 0.935, -0.385], 0.016, 8)
    m.paint(RUBBER, 0.85, 0).tube([v(0.2, 0.935, -0.385), v(0.3, 0.932, -0.36), v(0.405, 0.922, -0.325)], [0.017, 0.019, 0.018], 9)
    m.paint(ACCENT, 0.35, 0.6).rod([0.405, 0.922, -0.325], [0.425, 0.92, -0.318], 0.022, 9)
    m.paint(STEEL, 0.3, 0.9).tube([v(0.19, 0.925, -0.42), v(0.27, 0.92, -0.43), v(0.38, 0.905, -0.39)], [0.008, 0.007, 0.005], 6)
  })
  m.paint(STEEL, 0.4, 0.8)
  m.place([0, 0.925, -0.408], [-0.46, 0, 0], () => m.box(0.27, 0.035, 0.09))
  m.place([0, 0.72, -0.508], [-0.46, 0, 0], () => m.box(0.26, 0.04, 0.09))
  // Mudguard hugging the tyre.
  m.paint(PAINT, 0.24, 0.1)
  const arc = Array.from({ length: 11 }, (_, i) => {
    const angle = -0.35 + (i / 10) * 2.2
    const width = 0.07 - Math.abs(i - 4) * 0.004
    return Array.from({ length: 7 }, (_, j) => {
      const across = (j / 6) * 2 - 1
      const r = 0.342 - across * across * 0.03
      return v(across * width, 0.3 + Math.sin(angle) * r, -0.71 - Math.cos(angle) * r)
    })
  })
  m.grid(arc)
  m.grid(arc.map((row) => row.map((p) => p.clone().lerp(FRONT_AXLE, 0.02))).reverse())
  // Dash screen in front of the rider.
  m.paint(RUBBER, 0.3, 0.2).place([0, 0.985, -0.47], [-0.75, 0, 0], () => m.box(0.17, 0.02, 0.1))
  m.paint(LAMP, 0.4, 0, 0.7).place([0, 0.997, -0.463], [-0.75, 0, 0], () => m.box(0.14, 0.004, 0.07))
  return m.build()
}

function engine(m: Modeler): void {
  m.paint(RUBBER, 0.55, 0.55)
  m.loft(slices([[-0.3, 0.44, 0.1, 0.12], [-0.22, 0.43, 0.165, 0.17], [0.06, 0.42, 0.175, 0.17], [0.2, 0.42, 0.13, 0.13]], 5), 16)
  // Cooling fins on the leaning cylinder.
  m.place([0, 0.64, -0.17], [-0.42, 0, 0], () => {
    m.paint(STEEL, 0.5, 0.75)
    for (let i = 0; i < 6; i += 1) m.move(0, i * 0.028 - 0.07, 0, () => m.box(0.27, 0.012, 0.2))
    m.paint(RUBBER, 0.5, 0.5).box(0.23, 0.18, 0.17)
  })
  m.mirror(() => {
    m.paint(STEEL, 0.38, 0.85).move(0.165, 0.4, 0.02, () => m.spin([[0.001, 0.03], [0.07, 0.028], [0.085, 0.012], [0.088, -0.02]], 18))
    m.paint(GOLD, 0.35, 0.8).move(0.198, 0.4, 0.02, () => m.spin([[0.001, 0.004], [0.035, 0.003], [0.04, -0.004]], 14))
    // Aluminium spars from the steering head to the swingarm.
    m.paint(STEEL, 0.36, 0.9)
    m.grid([
      [v(0.055, 0.87, -0.42), v(0.085, 0.83, -0.42), v(0.085, 0.73, -0.44), v(0.055, 0.7, -0.44)],
      [v(0.13, 0.82, -0.24), v(0.165, 0.79, -0.24), v(0.165, 0.68, -0.25), v(0.13, 0.66, -0.25)],
      [v(0.14, 0.68, 0.02), v(0.178, 0.66, 0.02), v(0.178, 0.55, 0.0), v(0.14, 0.53, 0.0)],
      [v(0.13, 0.5, 0.17), v(0.168, 0.49, 0.18), v(0.168, 0.34, 0.16), v(0.13, 0.33, 0.15)],
    ].map((row) => row.reverse()), { loop: true })
    // Header pipes sweeping under the engine, then up to the tail.
    m.paint(GOLD, 0.32, 0.85)
    m.tube([v(0.06, 0.58, -0.33), v(0.075, 0.46, -0.39), v(0.08, 0.3, -0.33), v(0.075, 0.24, -0.16), v(0.07, 0.24, 0.05)], 0.021, 8)
    m.tube([v(0.12, 0.3, 0.12), v(0.125, 0.4, 0.27), v(0.115, 0.62, 0.42), v(0.095, 0.72, 0.6)], [0.02, 0.022, 0.026, 0.03], 9)
    // Foot rests and heel guards.
    m.paint(STEEL, 0.4, 0.8).rod([0.13, 0.42, 0.34], [0.265, 0.4, 0.34], 0.012, 7)
    m.plate([[0.24, 0.5], [0.36, 0.54], [0.4, 0.4], [0.31, 0.35]], 0.012)
  })
}

function swingarm(m: Modeler): void {
  m.mirror(() => {
    m.paint(STEEL, 0.4, 0.85)
    m.grid([
      [v(0.1, 0.45, 0.14), v(0.15, 0.45, 0.14), v(0.15, 0.33, 0.14), v(0.1, 0.33, 0.14)],
      [v(0.115, 0.44, 0.36), v(0.15, 0.44, 0.36), v(0.15, 0.33, 0.36), v(0.115, 0.33, 0.36)],
      [v(0.12, 0.38, 0.62), v(0.145, 0.38, 0.62), v(0.145, 0.27, 0.62), v(0.12, 0.27, 0.62)],
      [v(0.12, 0.35, 0.76), v(0.142, 0.35, 0.76), v(0.142, 0.285, 0.76), v(0.12, 0.285, 0.76)],
    ].map((row) => row.reverse()), { loop: true, capStart: true, capEnd: true })
    m.paint(ACCENT, 0.35, 0.6).move(0.148, 0.318, 0.7, () => m.spin([[0.001, 0.012], [0.026, 0.01], [0.03, -0.004]], 12))
  })
  // Shock absorber, chain and guard.
  m.paint(ACCENT, 0.4, 0.4)
  const coil = Array.from({ length: 57 }, (_, i) => {
    const angle = (i / 8) * TAU
    return v(Math.cos(angle) * 0.034, 0.45 + i * 0.0036, 0.265 - i * 0.0011 + Math.sin(angle) * 0.034)
  })
  m.tube(coil, 0.007, 5)
  m.paint(RUBBER, 0.6, 0.6)
  m.rod([-0.105, 0.37, 0.12], [-0.105, 0.385, 0.7], 0.008, 5)
  m.rod([-0.105, 0.3, 0.12], [-0.105, 0.25, 0.7], 0.008, 5)
  // Hugger over the rear tyre.
  m.paint(RUBBER, 0.5, 0.1)
  const arc = Array.from({ length: 8 }, (_, i) => {
    const angle = 1.0 + (i / 7) * 1.5
    return Array.from({ length: 7 }, (_, j) => {
      const across = (j / 6) * 2 - 1
      const r = 0.352 - across * across * 0.04
      return v(across * 0.1, 0.318 + Math.sin(angle) * r, 0.7 - Math.cos(angle) * r)
    })
  })
  m.grid(arc)
  m.grid(arc.map((row) => row.map((p) => p.clone().lerp(REAR_AXLE, 0.02))).reverse())
}

function bodywork(m: Modeler): void {
  // Tank: broad shoulders at the front, cut away for the knees.
  m.paint(PAINT, 0.18, 0.2)
  m.loft([
    { z: -0.39, y: 0.87, halfWidth: 0.08, halfHeight: 0.06, square: 3 },
    { z: -0.34, y: 0.9, halfWidth: 0.16, halfHeight: 0.1, square: 3.4, taper: 0.2 },
    { z: -0.24, y: 0.905, halfWidth: 0.2, halfHeight: 0.128, square: 3.6, taper: 0.3 },
    { z: -0.12, y: 0.895, halfWidth: 0.185, halfHeight: 0.128, square: 3.6, taper: 0.34 },
    { z: -0.02, y: 0.87, halfWidth: 0.14, halfHeight: 0.105, square: 3.2, taper: 0.26 },
    { z: 0.08, y: 0.84, halfWidth: 0.105, halfHeight: 0.07, square: 3, taper: 0.1 },
    { z: 0.14, y: 0.815, halfWidth: 0.09, halfHeight: 0.045, square: 2.6 },
  ], 24)
  m.paint(STEEL, 0.25, 0.95).place([0, 1.036, -0.19], [-0.02, 0, Math.PI / 2], () => m.spin([[0.001, 0.008], [0.03, 0.007], [0.034, -0.004]], 16))

  // Nose cowl: a low, sharp beak.
  m.paint(PAINT, 0.18, 0.2)
  m.loft(NOSE, 28)
  // Smoked screen.
  m.paint(RUBBER, 0.06, 0.55)
  const screen = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5
    return Array.from({ length: 11 }, (_, j) => {
      const across = (j / 10) * 2 - 1
      const width = 0.105 + t * 0.055
      return v(across * width, 0.875 + t * 0.255 - across * across * (0.05 + t * 0.03), -0.86 + t * 0.4 + across * across * 0.09)
    })
  })
  m.grid(screen).grid(screen.map((row) => row.map((p) => p.clone().add(v(0, -0.006, 0.006)))).reverse())
  // Headlights: a dark mask with two angled eyes, a daylight line below, and small wings.
  m.mirror(() => {
    m.paint(RUBBER, 0.1, 0.4).grid(onNose([[0.004, 0.735], [0.125, 0.757]], [[0.004, 0.8], [0.168, 0.832]], 0.003))
    m.paint(LAMP, 0.3, 0, 9).grid(onNose([[0.022, 0.752], [0.128, 0.783]], [[0.026, 0.768], [0.142, 0.812]], 0.006))
    m.paint(LAMP, 0.3, 0, 2.5).grid(onNose([[0.012, 0.7], [0.12, 0.727]], [[0.012, 0.706], [0.122, 0.734]], 0.004))
    m.paint(RUBBER, 0.3, 0.3).place([0.232, 0.72, -0.76], [0.14, 0, -0.2], () => m.box(0.12, 0.009, 0.14))
    m.paint(ACCENT, 0.3, 0.1).place([0.29, 0.703, -0.76], [0.14, 0, -0.2], () => m.box(0.008, 0.055, 0.15))
  })

  // Side fairings, bulging around the radiator and tucking in at the belly.
  m.mirror(() => {
    m.paint(PAINT, 0.2, 0.12)
    const rows: Array<Array<[x: number, y: number, z: number]>> = [
      [[0.2, 0.86, -0.6], [0.215, 0.72, -0.56], [0.2, 0.6, -0.48], [0.17, 0.46, -0.4], [0.13, 0.32, -0.36]],
      [[0.21, 0.87, -0.48], [0.25, 0.72, -0.46], [0.245, 0.58, -0.4], [0.215, 0.42, -0.33], [0.155, 0.25, -0.29]],
      [[0.2, 0.84, -0.36], [0.245, 0.7, -0.32], [0.25, 0.55, -0.26], [0.225, 0.38, -0.2], [0.16, 0.2, -0.15]],
      [[0.185, 0.77, -0.24], [0.22, 0.64, -0.16], [0.232, 0.5, -0.08], [0.215, 0.35, -0.02], [0.155, 0.19, 0.03]],
      [[0.175, 0.68, -0.13], [0.2, 0.56, -0.02], [0.208, 0.44, 0.08], [0.19, 0.32, 0.14], [0.13, 0.21, 0.19]],
    ]
    const shell = rows.map((row) => row.map(([x, y, z]) => v(x, y, z)))
    const steps = m.detail < 0.6 ? 1 : 3
    m.grid(smooth(shell, steps).reverse())
    m.paint(RUBBER, 0.7, 0).grid(smooth(shell.map((row) => row.map((p) => p.clone().add(v(-0.012, 0, 0)))), 1))
  })
  m.paint(RUBBER, 0.5, 0.2).loft(slices([[-0.33, 0.27, 0.13, 0.03], [-0.15, 0.2, 0.15, 0.03], [0.05, 0.19, 0.145, 0.03], [0.22, 0.22, 0.11, 0.03]], 3), 14)

  // Seat and tail.
  m.paint(RUBBER, 0.82, 0).loft(slices([[0.09, 0.8, 0.09, 0.035], [0.2, 0.795, 0.135, 0.04], [0.36, 0.8, 0.14, 0.042], [0.47, 0.83, 0.115, 0.04]], 3), 16)
  m.paint(PAINT, 0.18, 0.2).loft([
    { z: 0.41, y: 0.82, halfWidth: 0.115, halfHeight: 0.055, square: 3.4 },
    { z: 0.5, y: 0.862, halfWidth: 0.142, halfHeight: 0.085, square: 3.6, taper: 0.3 },
    { z: 0.66, y: 0.9, halfWidth: 0.135, halfHeight: 0.075, square: 3.6, taper: 0.34 },
    { z: 0.84, y: 0.94, halfWidth: 0.112, halfHeight: 0.048, square: 3.4, taper: 0.3 },
    { z: 1.0, y: 0.968, halfWidth: 0.082, halfHeight: 0.02, square: 3 },
  ], 24)
  m.paint(RUBBER, 0.6, 0.2).loft(slices([[0.42, 0.745, 0.1, 0.03], [0.7, 0.8, 0.1, 0.035], [0.95, 0.88, 0.075, 0.03]], 3), 14)
  m.mirror(() => {
    for (let i = 0; i < 3; i += 1) m.place([0.121 - i * 0.006, 0.878 + i * 0.012, 0.66 + i * 0.07], [0.5, 0, 0], () => m.box(0.02, 0.008, 0.06))
  })
  // Tail light: a wide bar with two hooks.
  m.paint(TAIL, 0.3, 0, 7).move(0, 0.93, 0.995, () => m.box(0.15, 0.014, 0.02))
  m.mirror(() => m.paint(TAIL, 0.3, 0, 7).tube([v(0.078, 0.93, 0.99), v(0.105, 0.918, 0.95), v(0.118, 0.9, 0.87)], 0.0075, 6))

  // Twin exhausts under the tail.
  m.mirror(() => {
    m.paint(STEEL, 0.28, 0.95).tube([v(0.095, 0.72, 0.6), v(0.09, 0.745, 0.76), v(0.085, 0.76, 1.0)], [0.03, 0.042, 0.04], 14, false)
    m.paint(RUBBER, 0.4, 0.6).tube([v(0.085, 0.758, 0.95), v(0.085, 0.76, 1.015)], [0.044, 0.041], 14, false)
    m.paint(RUBBER, 0.9, 0.2).tube([v(0.085, 0.76, 0.9), v(0.085, 0.76, 0.96)], 0.039, 14)
    m.paint(HEAT, 0.7, 0, 0.35).tube([v(0.085, 0.76, 0.958), v(0.085, 0.76, 0.963)], 0.022, 10)
  })
}

/** Adds rows and columns to a rough shell, with soft curves through every point. */
function smooth(rows: THREE.Vector3[][], steps: number): THREE.Vector3[][] {
  const refine = (points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points).getPoints((points.length - 1) * steps)
  const wide = rows.map(refine)
  const columns = wide[0].map((_, j) => refine(wide.map((row) => row[j])))
  return columns[0].map((_, i) => columns.map((column) => column[i]))
}

export interface WheelParts {
  tyre: THREE.BufferGeometry
  spokes: THREE.BufferGeometry
  blur: THREE.BufferGeometry
}

export interface BikeParts {
  body: THREE.BufferGeometry
  steering: THREE.BufferGeometry
  front: WheelParts
  rear: WheelParts
}

/** `detail` of 1 is for close-ups. Below that, everything round gets fewer sides. */
export function buildBike(detail: number): BikeParts {
  const m = new Modeler(detail)
  engine(m)
  swingarm(m)
  bodywork(m)
  const wheelParts = (radius: number, width: number, front: boolean): WheelParts => ({
    tyre: wheel(radius, width, front, detail),
    spokes: spokes(radius, width, detail),
    blur: spokeBlur(radius, detail),
  })
  return {
    body: m.build(),
    steering: steering(detail),
    front: wheelParts(0.3, 0.12, true),
    rear: wheelParts(0.318, 0.19, false),
  }
}
