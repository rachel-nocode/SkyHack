import * as THREE from 'three'
import { Rng } from '../../sim/rng'
import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import type { Modeler } from '../modeling'
import { roadMatrix, roadPoint, sweep, type SweepPart } from '../ribbon'
import { WallBuilder } from './facade'
import { FIRELIGHT, FOOT, Mill } from './mill'
import { ladle, millPiece } from './mill-road'
import { MILL } from './paint'
import type { HallLight } from './scenery'
import type { Site } from './site'

/** The hall where the gang melts down what it steals. The road runs between two rivers of steel. */

/** Light from both sides and from below, off everything that glows. */
export const FOUNDRY_LIGHT: HallLight = { gap: 28, height: 9, aside: 11, power: 1100, tone: [1, 0.5, 0.17], glow: [0.6, 0.23, 0.075], lift: -0.3 }

const EDGE = ROAD_HALF_WIDTH
const FLOOR = -1.6
const WALL = 30
const EAVES = 21
/** Under the middle of the roof. The road mirrors the three long lamps that hang there. */
const CEILING = 28
const COLUMN = 15.8
/** The rivers run in brick channels, high enough to see over the barrier. */
const RIVER = { from: 11.4, to: 13.9, high: 1 } as const
/** Outside: how wide the building is, and how high its front stands over the road. */
const OUTSIDE = { half: 44, front: 38 } as const
const DOORWAY = { half: 15, high: 17 } as const

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const mirrored = ({ surface, outline }: SweepPart): SweepPart[] => [
  { surface, outline }, { surface, outline: outline.map(([x, h]): [number, number] => [-x, h]).reverse() },
]

const SHELL: SweepPart[] = [
  { surface: [MILL.iron, 0.9, 0.2, 0], outline: [[WALL, EAVES], [11, CEILING], [-11, CEILING], [-WALL, EAVES]] },
  ...[-7.5, 0, 7.5].map((x): SweepPart => ({ surface: [MILL.lamp, 0.5, 0, 3.2], outline: [[x + 0.5, CEILING - 0.1], [x - 0.5, CEILING - 0.1]] })),
  ...([
    { surface: [MILL.soot, 0.7, 0, 0], outline: [[EDGE + 0.6, FLOOR], [RIVER.from - 0.6, FLOOR]] },
    { surface: [MILL.soot, 0.7, 0, 0], outline: [[RIVER.to + 0.6, FLOOR], [WALL, FLOOR]] },
    { surface: [MILL.rust, 0.85, 0, 0], outline: [[WALL, FLOOR], [WALL, EAVES]] },
    // Brick banks on both sides of the river. The one behind it is higher, and catches the glow.
    { surface: [MILL.iron, 0.95, 0, 0], outline: [[RIVER.from - 0.6, FLOOR], [RIVER.from - 0.6, RIVER.high + 0.1], [RIVER.from, RIVER.high + 0.1], [RIVER.from, RIVER.high - 0.1]] },
    { surface: [MILL.rust, 0.95, 0, 0], outline: [[RIVER.to, RIVER.high - 0.1], [RIVER.to, RIVER.high + 1.5], [RIVER.to + 0.6, RIVER.high + 1.5], [RIVER.to + 0.6, FLOOR]] },
    // The rail that the cranes run on.
    { surface: [MILL.hazard, 0.6, 0.2, 0], outline: [[COLUMN - 1.5, 16.6], [COLUMN - 1.5, 15.2], [COLUMN - 0.2, 15.2]].reverse() as Array<[number, number]> },
  ] satisfies SweepPart[]).flatMap(mirrored),
]

/** One of the steel frames that hold up the roof. */
function rib(mill: Mill, m: Modeler): void {
  m.paint(MILL.oxide, 0.7, 0.35)
  m.mirror(() => {
    mill.beam([COLUMN, FLOOR, 0], [COLUMN, 23.4, 0], 0.9, 1.5)
    mill.beam([COLUMN, 19.4, 0], [WALL, EAVES - 0.6, 0], 0.7)
    mill.beam([WALL - 0.4, FLOOR, 0], [WALL - 0.4, EAVES, 0], 0.8, 1.2)
    mill.beam([COLUMN, 12, 0], [COLUMN + 6, 20, 0], 0.5)
  })
  m.paint(MILL.iron, 0.7, 0.4)
  mill.beam([-COLUMN, 19.4, 0], [COLUMN, 19.4, 0], 0.7, 1)
  const bays = 8
  for (let i = 0; i < bays; i += 1) {
    const x = -COLUMN + (i * COLUMN * 2) / bays
    const next = x + (COLUMN * 2) / bays
    const roof = (at: number) => (Math.abs(at) < 11 ? CEILING - 0.5 : 26)
    mill.beam([x, i % 2 ? roof(x) : 19.4, 0], [next, i % 2 ? 19.4 : roof(next), 0], 0.42)
  }
  m.paint(MILL.lamp, 0.4, 0, 6)
  m.mirror(() => m.move(COLUMN - 0.7, 6.4, 0, () => m.box(0.3, 0.9, 0.5)))
}

/** A pear of white-hot steel, tipped over until it pours into the river. `side` is 1 on the right of the road. */
function converter(site: Site, s: number, side: 1 | -1, rng: Rng): void {
  const spot = (x: number, h: number) => roadPoint(s, side * x, h)
  const middle = 21.4
  const high = 8.6
  const tilt = 0.95
  millPiece(site, (mill, m) => m.at(roadMatrix(s, 0, 0, undefined, true), () => {
    m.at(new THREE.Matrix4().makeScale(side, 1, 1), () => {
      m.place([middle, high, 0], [0, 0, tilt], () => {
        m.paint(MILL.rust, 0.8, 0.35)
        mill.round([[0.01, -5], [2.6, -4.6], [3.9, -2.8], [3.9, 1], [2.1, 4.3], [2.1, 5], [1.7, 5], [1.6, 4]], 26)
        m.paint(MILL.iron, 0.6, 0.5)
        mill.hoop(3.9, -0.7, 0.6, 1.5, 26)
        mill.hoop(2.6, 3.4, 0.25, 0.4, 26)
        m.paint(MILL.hot, 0.4, 0, 12).move(0, 4.2, 0, () => mill.round([[1.75, 0], [0.01, 0.06]], 22))
      })
      m.paint(MILL.iron, 0.7, 0.4)
      for (const z of [-5.2, 5.2]) {
        for (const x of [-3.4, 3.4]) mill.beam([middle + x, FLOOR, z], [middle, high + 0.6, z], 1)
        m.rod([middle, high, z * 0.7], [middle, high, z * 1.12], 0.75, 12)
      }
      m.paint(MILL.hazard, 0.6, 0.2)
      mill.beam([middle - 2.6, 3, -5.2], [middle - 2.6, 3, 5.2], 0.4)
    })
  }), site.surfaces.foundry)

  const lip = { x: middle - Math.sin(tilt) * 4.7 - 0.9, h: high + Math.cos(tilt) * 4.7 - 1 }
  const landing = (RIVER.from + RIVER.to) / 2
  const path = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8
    return spot(lip.x + (landing - lip.x) * t, lip.h + (RIVER.high - lip.h) * t * t)
  })
  site.molten.pour(path, (t) => 0.62 - t * 0.24, 13)
  site.surfaces.glow.shine(s, side, [9, 3.6, 0.9], 0.9)
  site.sparks.spray(spot(landing, RIVER.high + 0.2), v(0, 7.5, 0), 4.2, 56, rng)
  site.sparks.spray(spot(lip.x, lip.h), v(0, 4, 0), 2.6, 16, rng)
  site.fire.rise(spot(lip.x + 0.4, lip.h + 0.6), { width: 3.4, height: 12, spread: 1.5, drift: 0 })
  site.halos.shine(spot(lip.x, lip.h), 9, [0.5, 0.18, 0.04], 1)
  site.halos.shine(spot(landing, RIVER.high + 1), 8, [0.5, 0.19, 0.045], 1)
}

/** Fresh ingots in rows, white hot at one end of the stack and nearly dark at the other. */
function ingots(m: Modeler, side: 1 | -1, rng: Rng): void {
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 4; i += 1) {
      const heat = Math.max(0.5, 7.5 - i * 1.7 - row * 0.8 + rng.range(-0.8, 0.8))
      m.paint(MILL.hot, 0.6, 0, heat).move(side * (18.6 + i * 2.5), FLOOR + 0.8 + row * 1.5, rng.range(-0.3, 0.3), () => m.box(1.5, 1.25, 6.4))
    }
  }
}

/** A travelling crane with its ladle over one of the rivers, or high over the road. */
function crane(site: Site, s: number, x: number): void {
  millPiece(site, (mill, m) => m.at(roadMatrix(s, 0, 0, undefined, true), () => {
    m.paint(MILL.hazard, 0.6, 0.25)
    for (const z of [-2.2, 2.2]) mill.beam([-COLUMN + 1, 17.4, z], [COLUMN - 1, 17.4, z], 0.8, 1.6)
    m.paint(MILL.oxide, 0.6, 0.35).move(x, 18.7, 0, () => m.box(3.6, 1.6, 5.4))
    m.paint(MILL.soot, 0.5, 0.6)
    for (const side of [-1.9, 1.9]) m.rod([x + side, 13.2, 0], [x + side * 0.7, 17.6, 0], 0.12, 6)
    m.move(x, 0, 0, () => ladle(mill, m, 9.9))
  }), site.surfaces.foundry)
  site.halos.shine(roadPoint(s, x, 13.4), 11, FIRELIGHT, 0.5)
}

/** The end of the building: a steel wall as high as a church, with a gate in it for the road. */
function front(site: Site, walls: WallBuilder, s: number, end: 1 | -1): void {
  const matrix = roadMatrix(s, 0, 0, undefined, true)
  const out = v(0, 0, end).transformDirection(matrix)
  const panel = (left: number, right: number, low: number, high: number) => {
    const at = (x: number, y: number) => v(x, y, 0).applyMatrix4(matrix)
    walls.panel([at(left, low), at(right, low), at(right, high), at(left, high)], [out, out], [left + 60, right + 60], [low + 96, high + 96], [0, 0.4, 0.2])
  }
  panel(-OUTSIDE.half, -DOORWAY.half, FOOT, OUTSIDE.front - 10)
  panel(DOORWAY.half, OUTSIDE.half, FOOT, OUTSIDE.front - 10)
  panel(-DOORWAY.half, DOORWAY.half, DOORWAY.high, OUTSIDE.front - 10)
  millPiece(site, (mill, m) => m.at(matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, end * 0.6)), () => {
    m.paint(MILL.oxide, 0.7, 0.35)
    // The gable, and a frame around the gate.
    m.plate([[0.5, OUTSIDE.front - 10], [-0.5, OUTSIDE.front - 10], [-0.5, OUTSIDE.front - 8], [0.5, OUTSIDE.front - 8]], OUTSIDE.half * 2)
    for (const side of [-1, 1]) {
      mill.beam([side * OUTSIDE.half, OUTSIDE.front - 9, 0], [side * 12, OUTSIDE.front, 0], 1.4)
      mill.beam([side * DOORWAY.half, FOOT, 0], [side * DOORWAY.half, DOORWAY.high + 1, 0], 2, 2.4)
      m.paint(MILL.hot, 0.4, 0, 4).move(side * (DOORWAY.half - 1.15), 8, end * 0.6, () => m.box(0.24, 15, 0.24))
      m.paint(MILL.oxide, 0.7, 0.35)
    }
    m.move(0, OUTSIDE.front - 4.6, 0, () => m.box(24.6, 9.6, 1))
    mill.beam([-12, OUTSIDE.front, 0], [12, OUTSIDE.front, 0], 1.4)
    const teeth = 20
    for (let i = 0; i < teeth; i += 1) {
      m.paint(i % 2 ? MILL.hazard : MILL.iron, 0.6, 0.1).move((i + 0.5 - teeth / 2) * ((DOORWAY.half * 2) / teeth), DOORWAY.high + 0.9, 0, () => m.box((DOORWAY.half * 2) / teeth, 1.9, 2.4))
    }
    m.paint(MILL.lamp, 0.4, 0, 6)
    for (let x = -9; x <= 9; x += 3) m.move(x, OUTSIDE.front - 11.6, end * 1.3, () => m.box(1.4, 0.24, 0.5))
  }))
  if (end === 1) site.signs.add('foundryName', matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, OUTSIDE.front - 15, 0.9)), 27, 2)
}

/** Stands wherever the course has a hall. */
export function buildFoundry(site: Site): void {
  const { track, surfaces: { foundry, millWalls } } = site
  const [hall]: readonly Span[] = track.course.halls
  const length = hall.to - hall.from
  const rng = new Rng(1720)
  // Keeps the glow of the sky out.
  site.add(sweep(SHELL, hall.from, hall.to, 6), foundry, { cast: true })

  const gap = 12
  for (let start = 6; start < length; start += gap * 7) {
    millPiece(site, (mill, m) => {
      for (let d = start; d < Math.min(start + gap * 7, length); d += gap) m.at(roadMatrix(hall.from + d, 0, 0, undefined, true), () => rib(mill, m))
    }, foundry)
  }

  const bank = (x: number) => Array.from({ length: Math.ceil(length / 6) + 1 }, (_, i) => roadPoint(Math.min(hall.from + i * 6, hall.to), x, RIVER.high))
  for (const side of [-1, 1] as const) {
    site.molten.river(bank(side * RIVER.from), bank(side * RIVER.to), -5)
    for (let d = 0; d < length; d += 5) site.surfaces.glow.shine(hall.from + d, side, [0.9, 0.3, 0.06], 4)
  }

  // Something burns between all of the ribs: converters, ingots, and doors into bigger fires.
  for (let i = 0; i * 24 + 24 < length; i += 1) {
    const s = hall.from + 24 + i * 24
    const side = i % 2 ? 1 : -1
    converter(site, s, side, rng)
    millPiece(site, (_, m) => m.at(roadMatrix(s, 0, 0, undefined, true), () => {
      ingots(m, -side as 1 | -1, rng)
      for (const at of [-1, 1]) {
        m.paint(MILL.iron, 0.8, 0.3).move(at * (WALL - 0.5), 4.4, 0, () => m.box(1.4, 12.6, 9))
        m.paint(MILL.hot, 0.5, 0, 3.6).move(at * (WALL - 1.25), 3.6, 0, () => m.box(0.12, 9, 6.4))
      }
    }), foundry)
    site.halos.shine(roadPoint(s, -side * 20, 3), 9, [0.2, 0.065, 0.013], 0.3)
  }
  for (const [d, x] of [[72, 0], [170, -5.5], [262, 5]]) crane(site, hall.from + d, x)

  const walls = new WallBuilder()
  front(site, walls, hall.from - 1, 1)
  front(site, walls, hall.to + 1, -1)
  for (const side of [-1, 1]) {
    for (let s = hall.from - 1; s < hall.to + 1; s += 20) {
      const next = Math.min(s + 20, hall.to + 1)
      const at = (along: number, h: number) => roadPoint(along, side * OUTSIDE.half, h)
      const away = roadPoint(s, side, 0).sub(roadPoint(s, 0, 0))
      walls.panel([at(s, FOOT), at(next, FOOT), at(next, OUTSIDE.front - 10), at(s, OUTSIDE.front - 10)], [away, away], [s, next], [1, OUTSIDE.front - 10 + 96], [0, 0.6, 0.3])
    }
  }
  site.add(walls.build(), millWalls, { cast: true })
  // Seen from outside, over the roof.
  for (const [d, x] of [[20, -32], [20, 32], [110, -32], [200, 32], [320, -32], [320, 32]]) {
    millPiece(site, (mill, m) => m.at(roadMatrix(hall.from + d, x, 0, undefined, true), () => mill.chimney(66 + (d % 3) * 8, 3.2, d % 40 ? 'smoke' : 'fire', MILL.oxide)))
  }
}
