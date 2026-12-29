import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { Rng } from '../../sim/rng'
import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import type { Modeler } from '../modeling'
import { roadMatrix, roadPoint, sweep, type SweepPart } from '../ribbon'
import { SHOPS, WallBuilder } from './facade'
import type { HallLight } from './scenery'
import type { Site } from './site'

/** The tower the road drives straight through: a tall hall of shops, with ribs of light, balconies and palms. */

export const ATRIUM_COLORS = ['#cfc4b4', '#2b2724', '#c08f4c', '#6d9a3f', '#6b5138', '#ff6a45', '#fff1dc', '#45d6cf'] as const
const STONE = 0
const BRONZE = 1
const BRASS = 2
const LEAF = 3
const BARK = 4
const CORAL = 5
const BRIGHT = 6
const TEAL = 7

const WALL = 17
const FLOOR = -1.5
const CEILING = 25
const SHOP_FLOOR = -1
const STOREY = 5.2
const STOREYS = [1, 2, 3, 4].map((n) => SHOP_FLOOR + n * STOREY)
const HALF_WIDTH = 50
/** Rings of light hang over the road, and shops shine from both sides. */
export const ATRIUM_LIGHT: HallLight = { gap: 20, height: 15.5, aside: 0, power: 420, tone: [1, 0.82, 0.6], glow: [1, 0.74, 0.48], lift: 0.3 }
const TOP = 165

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const HALL: SweepPart[] = [
  { surface: [STONE, 0.22, 0, 0], outline: [[ROAD_HALF_WIDTH + 0.6, FLOOR], [WALL, FLOOR]] },
  { surface: [STONE, 0.22, 0, 0], outline: [[-WALL, FLOOR], [-ROAD_HALF_WIDTH - 0.6, FLOOR]] },
  // A stone step below the shop windows.
  { surface: [STONE, 0.4, 0, 0], outline: [[WALL, FLOOR], [WALL, SHOP_FLOOR]] },
  { surface: [STONE, 0.4, 0, 0], outline: [[-WALL, SHOP_FLOOR], [-WALL, FLOOR]] },
  { surface: [BRONZE, 0.45, 0.6, 0], outline: [[WALL, CEILING], [11, CEILING + 3], [-11, CEILING + 3], [-WALL, CEILING]] },
  ...[-7.5, 0, 7.5].map((x): SweepPart => ({
    surface: [BRIGHT, 0.5, 0, 3], outline: [[x + 0.45, CEILING + 2.9], [x - 0.45, CEILING + 2.9]],
  })),
  ...STOREYS.flatMap((h): SweepPart[] => [1, -1].flatMap((side) => balcony(h, side))),
]

/** Floor slab, lit underside and rail. Outlines run the other way round on the left. */
function balcony(h: number, side: number): SweepPart[] {
  const outline = (points: Array<[number, number]>): Array<[number, number]> =>
    side === 1 ? points : points.map(([x, y]): [number, number] => [-x, y]).reverse()
  return [
    { surface: [STONE, 0.5, 0, 0], outline: outline([[WALL, h - 0.45], [WALL - 2.6, h - 0.45], [WALL - 2.6, h], [WALL, h]].reverse() as Array<[number, number]>) },
    { surface: [BRIGHT, 0.5, 0, 1.7], outline: outline([[WALL - 1.6, h - 0.47], [WALL - 2.3, h - 0.47]]) },
    { surface: [BRASS, 0.3, 0.9, 0], outline: outline([[WALL - 2.62, h + 0.9], [WALL - 2.62, h + 1.02], [WALL - 2.5, h + 1.02]]) },
  ]
}

function interior(m: Modeler, { from, to }: Span): void {
  const rng = new Rng(1430)
  const length = to - from
  const arch = [
    v(WALL - 2.8, FLOOR, 0), v(WALL - 2.8, 16, 0), v(WALL - 3.4, 20, 0), v(WALL - 5.6, 23.6, 0), v(WALL - 9.4, 26.2, 0), v(0, 27.2, 0),
  ]
  for (let d = 5; d < length; d += 10) {
    m.at(roadMatrix(from + d, 0, 0), () => {
      m.mirror(() => {
        m.paint(STONE, 0.4, 0.1).tube(arch, 0.42, 8, false)
        m.paint(BRIGHT, 0.4, 0, 3.4).tube(arch.map((p) => p.clone().add(v(-0.4, -0.12, 0.12))), 0.075, 5, false)
      })
    })
  }
  // Beams under the roof, close enough together to flicker past.
  m.paint(BRASS, 0.4, 0.8)
  for (let d = 2.5; d < length; d += 2.5) m.at(roadMatrix(from + d, 0, CEILING + 2.75), () => m.box(23, 0.35, 0.22))
  for (let d = 10; d < length; d += 10) {
    m.at(roadMatrix(from + d, 0, 0), () => {
      if (d % ATRIUM_LIGHT.gap === 0) {
        const ring = Array.from({ length: 33 }, (_, i) => v(Math.cos((i / 32) * TAU) * 5.4, ATRIUM_LIGHT.height, Math.sin((i / 32) * TAU) * 5.4))
        m.paint(BRIGHT, 0.4, 0, 3).tube(ring, 0.12, 6, false)
        m.paint(BRASS, 0.3, 0.9)
        for (const [x, z] of [[5.4, 0], [-5.4, 0], [0, 5.4], [0, -5.4]]) m.rod([x, 15.6, z], [0, CEILING + 2.8, 0], 0.025, 4)
      }
      m.mirror((side) => {
        palm(m, rng)
        shopSign(m, rng, side)
      })
    })
  }
}

/** Name boards over the ground floor. Nothing is written on them: at this speed they are only colour. */
function shopSign(m: Modeler, rng: Rng, side: number): void {
  const width = rng.range(3.4, 6.4)
  const glow = rng.pick([CORAL, TEAL, BRIGHT, BRASS])
  m.move(WALL - 0.35, SHOP_FLOOR + 3.9, rng.range(-1.2, 1.2) * side, () => {
    m.paint(BRONZE, 0.5, 0.6).box(0.3, 1, width)
    m.paint(glow, 0.5, 0, glow === BRASS ? 1.2 : 2.4).move(-0.18, 0, 0, () => m.box(0.06, 0.56, width - 0.5))
  })
}

function palm(m: Modeler, rng: Rng): void {
  const x = 12
  const tall = rng.range(5, 7.5)
  const lean = v(rng.range(-0.5, 0.3), 0, rng.range(-0.5, 0.5))
  m.paint(STONE, 0.6, 0).move(x, FLOOR + 0.45, 0, () => m.box(2.2, 0.9, 2.2))
  m.paint(BRASS, 0.35, 0.8).move(x, FLOOR + 0.93, 0, () => m.box(2.3, 0.08, 2.3))
  const foot = v(x, FLOOR + 0.9, 0)
  const crown = foot.clone().add(lean).setY(FLOOR + tall)
  const middle = foot.clone().lerp(crown, 0.5).addScaledVector(lean, -0.25)
  m.paint(BARK, 0.95, 0).tube([foot, middle, crown], [0.24, 0.15, 0.17], 7)
  m.paint(LEAF, 0.7, 0)
  const fronds = 17
  for (let i = 0; i < fronds; i += 1) frond(m, crown, (i / fronds) * TAU * 2.62, rng.range(2.3, 3), 0.2 + (i / fronds) * 1.15)
}

/** One leaf: a rib that arches over, with a fringe of narrow blades hanging off both sides. */
function frond(m: Modeler, root: THREE.Vector3, turn: number, long: number, lift: number): void {
  const out = v(Math.cos(turn), 0, Math.sin(turn))
  const side = v(-out.z, 0, out.x)
  const rib = (t: number) => root.clone().addScaledVector(out, long * t * (1 - t * 0.18)).add(v(0, long * (lift * t - 1.05 * t * t), 0))
  const blades = 9
  for (let i = 0; i < blades; i += 1) {
    const t = 0.1 + (i / blades) * 0.9
    const reach = 0.95 * Math.sin(Math.PI * (0.14 + t * 0.8)) * (long / 2.7)
    const start = rib(t - 0.05)
    const end = rib(t + 0.07)
    for (const way of [1, -1]) {
      const tip = rib(Math.min(1.08, t + 0.16)).addScaledVector(side, reach * way).add(v(0, -reach * 0.35, 0))
      // Seen from above and from below.
      m.face([start, end, tip]).face([end, start, tip])
    }
  }
}

/** Frame around the opening at each end of the hall. */
function portal(m: Modeler, end: 1 | -1, half: number): void {
  m.at(new THREE.Matrix4().makeTranslation(0, 0, end * (half + 1)), () => {
    m.mirror(() => {
      m.paint(STONE, 0.55, 0).move(WALL + 1.6, 9, 0, () => m.box(4.4, 42, 4))
      m.paint(BRIGHT, 0.4, 0, 3.2).move(WALL - 0.7, 11, end * 2.02, () => m.box(0.22, 30, 0.1))
    })
    m.paint(STONE, 0.55, 0).move(0, CEILING + 3.6, 0, () => m.box(WALL * 2 + 7.6, 6, 4))
    m.paint(BRIGHT, 0.4, 0, 3.2).move(0, CEILING + 0.9, end * 2.02, () => m.box(WALL * 2 - 1.2, 0.22, 0.1))
  })
}

/** Glass from the floor to the roof. Shops sit between the ribs and are one storey high. */
function shopFronts(walls: WallBuilder, hall: Span): void {
  const step = 10
  for (let s = hall.from - 5; s < hall.to + 5; s += step) {
    const from = Math.max(s, hall.from - 1)
    const to = Math.min(s + step, hall.to + 1)
    for (const side of [1, -1]) {
      const at = (along: number, high: number) => roadPoint(along, side * WALL, high)
      const inward = roadPoint(from, 0, 0).sub(roadPoint(from, side, 0))
      walls.panel(
        [at(from, SHOP_FLOOR), at(to, SHOP_FLOOR), at(to, CEILING), at(from, CEILING)], [inward, inward],
        [from - hall.from + 5, to - hall.from + 5], [0, CEILING - SHOP_FLOOR], [SHOPS, side * 0.31 + 0.5, 0.5],
      )
    }
  }
}

/** Stands wherever the course has a hall. */
export function buildAtrium(site: Site): void {
  const { track, signs, surfaces: { atrium, facade } } = site
  const [hall] = track.course.halls
  const half = (hall.to - hall.from) / 2
  const middle = roadMatrix(hall.from + half, 0, 0, undefined, true)
  // Keeps the low sun out.
  const shadow = { cast: true }

  site.add(sweep(HALL, hall.from - 1, hall.to + 1, 6), atrium, shadow)
  site.piece((m) => {
    interior(m, hall)
    m.at(middle, () => {
      portal(m, 1, half)
      portal(m, -1, half)
      m.paint(BRONZE, 0.7, 0.3).move(0, TOP + 0.4, 0, () => m.box(HALF_WIDTH * 2 + 1.4, 0.9, half * 2 + 1.4))
      m.paint(STONE, 0.8, 0).move(0, TOP + 4, 0, () => m.box(HALF_WIDTH * 1.2, 7, half * 1.2))
    })
  }, { cast: true, receive: false }, atrium)

  const walls = new WallBuilder()
  const block = (left: number, right: number, low: number, high: number, style: number) => {
    const at = (y: number) => [[left, half], [right, half], [right, -half], [left, -half]].map(([x, z]) => v(x, y, z).applyMatrix4(middle))
    walls.storey(at(low), at(high), [style, 0.37, 0.75], false)
  }
  block(-HALF_WIDTH, -WALL - 1.4, -90, CEILING + 5, 0)
  block(WALL + 1.4, HALF_WIDTH, -90, CEILING + 5, 0)
  block(-HALF_WIDTH, HALF_WIDTH, CEILING + 5, TOP, 0)
  shopFronts(walls, hall)
  site.add(walls.build(), facade, shadow)

  signs.add('atriumName', middle.clone().multiply(new THREE.Matrix4().makeTranslation(0, CEILING + 3.7, half + 3.1)), 26, 1.2)
}
