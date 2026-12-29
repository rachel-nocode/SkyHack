import * as THREE from 'three'
import { throb } from '../../sim/delivery'
import { lerp } from '../../sim/math'
import { ROAD_HALF_WIDTH } from '../../sim/track'
import { air } from '../atmosphere'
import { heartCard } from '../heart-light'
import { Modeler } from '../modeling'
import { roadMatrix, sweep, type SweepPart } from '../ribbon'
import { outline, type TowerPlan } from './city'
import { BASE, WallBuilder, WARD_BAY, WARDS, type Facade } from './facade'
import { nightShift } from './night-shift'
import { CONCRETE, COOL_LAMP, RED, STEEL, WARM_LAMP, WHITE } from './paint'
import type { HallLight } from './scenery'
import type { Site } from './site'
import { archedBeam, archLine, CANDLE } from './suspension'

/** Where the story ends: a white hospital over the clouds that holds its arms out to the road, with a beating heart of light as wide as a street. */

/** What the hall is painted with. It comes from the paint of the atrium. */
const [STONE, BRASS, BRIGHT, TEAL] = [0, 2, 6, 7]
export const HOSPITAL_LIGHT: HallLight = { gap: 16, height: 11.4, aside: 0, power: 230, tone: [1, 0.94, 0.88], glow: [0.74, 0.73, 0.76], lift: 0.25 }

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const EDGE = ROAD_HALF_WIDTH
/** The hall that the road rolls into: half its width, and its ceiling. */
const WALL = 13
const CEILING = 14
/** Floors are this high, all over the building. */
const FLOOR = 3.3
/** The tower over the hall. */
const TOWER = { width: 54, depth: 40, foot: 19, top: 19 + FLOOR * 62, taper: 0.24 } as const
const LOOK: Facade = [WARDS, 0.43, 1]
/** The two arms curve round the road, and get lower towards the ends. Every piece is a few windows wide. */
const ARM = { radius: 196, deep: 26, from: 0.135, to: 0.93, pieces: 14, windows: 4, floors: [27, 27, 25, 25, 22, 22, 19, 19, 15, 15, 11, 11, 8, 8] } as const
/** The heart on the tower: metres from side to side, how high up it is, and its beats a second. */
export const HOSPITAL_HEART = 50
const HEART_HIGH = 178
const RESTING = 1.15

/** Clean white walls that give off a little light of their own. */
const CLEAN = [BRIGHT, 0.3, 0, 0.12] as const
const HALL: SweepPart[] = [
  { surface: CLEAN, outline: [[-WALL, 0.1], [-EDGE - 0.6, 0.1]] },
  { surface: CLEAN, outline: [[EDGE + 0.6, 0.1], [WALL, 0.1]] },
  { surface: CLEAN, outline: [[WALL, 0.1], [WALL, CEILING]] },
  { surface: CLEAN, outline: [[-WALL, CEILING], [-WALL, 0.1]] },
  { surface: CLEAN, outline: [[WALL, CEILING], [-WALL, CEILING]] },
  { surface: [TEAL, 0.4, 0, 1.4], outline: [[WALL - 0.04, 1.9], [WALL - 0.04, 2.3]] },
  { surface: [TEAL, 0.4, 0, 1.4], outline: [[-WALL + 0.04, 2.3], [-WALL + 0.04, 1.9]] },
  ...[-6.5, 0, 6.5].map((x): SweepPart => ({ surface: [BRIGHT, 0.5, 0, 2.4], outline: [[x + 0.5, CEILING - 0.06], [x - 0.5, CEILING - 0.06]] })),
]
/** Metres between two pillars in the hall. */
const BAY = 9

/** The doors at the far end, full of light. */
function welcome(m: Modeler, end: number): void {
  m.paint(...CLEAN).move(0, CEILING / 2, end, () => m.box(WALL * 2, CEILING, 1))
  m.paint(BRIGHT, 0.4, 0, 1.15).move(0, 4.1, end + 0.6, () => m.box(11, 8, 0.2))
  m.paint(TEAL, 0.4, 0, 2.4).move(0, 8.4, end + 0.7, () => m.box(12, 0.3, 0.3))
  m.paint(BRASS, 0.4, 0.4)
  for (const x of [-5.6, -1.85, 1.85, 5.6]) m.move(x, 4.1, end + 0.75, () => m.box(0.18, 8, 0.12))
}

/** One spot on the arms: `turn` along the curve, and how far out from the inside of it. */
const onArm = (turn: number, out: number, y: number) => v(Math.sin(turn) * (ARM.radius + out), y, ARM.radius - Math.cos(turn) * (ARM.radius + out))

function arms(walls: WallBuilder, m: Modeler, matrix: THREE.Matrix4, ground: number): void {
  const place = (point: THREE.Vector3) => point.applyMatrix4(matrix)
  const turn = (i: number) => lerp(ARM.from, ARM.to, i / ARM.pieces)
  const foot = BASE - ground
  for (const side of [-1, 1]) {
    ARM.floors.forEach((floors, i) => {
      const top = floors * FLOOR
      const [a, b] = [turn(i) * side, turn(i + 1) * side]
      const facing = (at: number) => v(-Math.sin(at), 0, Math.cos(at)).transformDirection(matrix)
      const wide = ((turn(1) - turn(0)) * ARM.radius)
      const wall = (from: number, to: number, outs: [number, number], ways: [THREE.Vector3, THREE.Vector3], across: [number, number], low: number) => walls.panel(
        [place(onArm(from, outs[0], low)), place(onArm(to, outs[1], low)), place(onArm(to, outs[1], top)), place(onArm(from, outs[0], top))],
        ways, across, [low - foot, top - foot], LOOK,
      )
      wall(a, b, [0, 0], [facing(a), facing(b)], [i * ARM.windows * WARD_BAY, (i + 1) * ARM.windows * WARD_BAY], foot)
      // Where the next piece is lower, the end shows.
      const after = (ARM.floors[i + 1] ?? 0) * FLOOR
      if (after < top) {
        const along = v(Math.cos(b) * side, 0, Math.sin(b) * side).transformDirection(matrix)
        wall(b, b, [0, ARM.deep], [along, along], [0, ARM.deep], after === 0 ? foot : after)
      }
      const slab = (y: number, thick: number, reach: number) => {
        const middle = onArm((a + b) / 2, ARM.deep / 2 - reach / 2, y)
        m.place([middle.x, middle.y, middle.z], [0, -(a + b) / 2, 0], () => m.box(wide * 1.015 + (reach * wide) / ARM.radius, thick, ARM.deep + reach))
      }
      m.paint(WHITE, 0.7, 0)
      slab(top + 0.5, 1.6, 2.4)
      // Tall fins catch the sun, like the pipes of an organ.
      for (let window = 0; window < ARM.windows; window += 2) {
        const at = lerp(a, b, window / ARM.windows)
        const middle = onArm(at, -0.6, (foot + top) / 2)
        m.place([middle.x, middle.y, middle.z], [0, -at, 0], () => m.box(0.7, top - foot, 1.8))
      }
      if (after < top) return
      m.paint(CONCRETE, 0.85, 0)
      slab(top + 2.6, 3, -11)
    })
  }
}

/** A round pad with a light every few steps, on one of the roofs. */
function helipad(m: Modeler, turn: number, high: number): void {
  const spot = onArm(turn, ARM.deep / 2, high)
  m.move(spot.x, spot.y, spot.z, () => {
    m.paint(STEEL, 0.6, 0.3).place([0, 2.4, 0], [0, 0, Math.PI / 2], () => m.spin([[0.01, 0.4], [12, 0.4], [12, -0.4], [0.01, -0.4]], 32))
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2
      m.paint(i % 2 ? COOL_LAMP : WARM_LAMP, 0.4, 0, 7).move(Math.cos(angle) * 11.6, 3, Math.sin(angle) * 11.6, () => m.ball(0.32, 5, 7))
    }
    m.paint(STEEL, 0.5, 0.5).rod([0, 0, 0], [0, 2.4, 0], 2, 12)
  })
}

export function buildHospital(site: Site): void {
  const { track, signs, surfaces: { atrium, facade, heart: light } } = site
  const [hall] = track.course.halls
  const matrix = roadMatrix(hall.from, 0, 0, undefined, true)
  const ground = matrix.elements[13]
  const long = hall.to - hall.from
  const shift = (x: number, y: number, z: number) => matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))

  // Keeps the sun out.
  const shadow = { cast: true }
  site.add(sweep(HALL, hall.from - 1, hall.to, 6), atrium, shadow)
  site.piece((m) => m.at(matrix, () => {
    welcome(m, -long + 5)
    for (let z = -BAY / 2; z > -long + 8; z -= BAY) {
      m.mirror(() => {
        m.paint(STONE, 0.5, 0).move(WALL - 0.3, CEILING / 2, z, () => m.box(0.8, CEILING, 0.8))
        m.paint(BRIGHT, 0.4, 0, 0.8).move(WALL - 0.05, 7.3, z - BAY / 2, () => m.box(0.1, 7.4, BAY - 2.6))
      })
    }
  }), shadow, atrium)
  nightShift(site, hall.to - 5)

  const walls = new WallBuilder()
  const block = (left: number, right: number, low: number, high: number) => {
    const at = (y: number) => [[left, 0], [right, 0], [right, -long], [left, -long]].map(([x, z]) => v(x, y, z).applyMatrix4(matrix))
    walls.storey(at(low), at(high), LOOK, false)
  }
  const out = TOWER.width / 2 + 3
  for (const side of [-1, 1]) block(Math.min(side * (WALL + 1.5), side * out), Math.max(side * (WALL + 1.5), side * out), BASE - ground, TOWER.foot - 4)
  const heading = Math.atan2(matrix.elements[2], matrix.elements[0])
  const middle = v(0, 0, -TOWER.depth / 2 - 2).applyMatrix4(matrix)
  const plan: TowerPlan = { x: middle.x, z: middle.z, radius: 0, turn: -heading, width: TOWER.width, depth: TOWER.depth, top: 0, style: WARDS, seed: LOOK[1], tint: LOOK[2] }
  const levels = 10
  const scale = (t: number) => 1 - TOWER.taper * t * t
  const ring = (t: number) => outline(plan, 32, 4.5, scale(t), 0, ground + lerp(TOWER.foot, TOWER.top, t))
  for (let i = 0; i < levels; i += 1) walls.storey(ring(i / levels), ring((i + 1) / levels), LOOK, true, ring(0))

  site.piece((m) => {
    m.at(matrix, () => {
      arms(walls, m, matrix, ground)
      m.paint(WHITE, 0.6, 0)
      // A white frame round the way in, and a roof in front of it.
      m.mirror(() => m.move(WALL + 3, TOWER.foot / 2 - 10, 1.5, () => m.box(5, TOWER.foot + 20, 5)))
      archedBeam(m, { half: WALL + 1, low: 9.5, rise: 4.3, high: TOWER.foot, deep: 4 })
      m.move(0, TOWER.foot + 0.6, -long / 2 + 3, () => m.box(out * 2 + 4, 3.4, long + 10))
      for (const t of [1 / 3, 2 / 3, 1]) {
        const slice = (z: number, grow: number) => ({ z, y: 0, halfWidth: (TOWER.width / 2) * scale(t) + grow, halfHeight: (TOWER.depth / 2) * scale(t) + grow, square: 4.5 })
        m.place([0, lerp(TOWER.foot, TOWER.top, t), -TOWER.depth / 2 - 2], [-Math.PI / 2, 0, 0], () => m.loft([slice(-1.4, 0.9), slice(1.4, 0.9)], 32))
      }
      m.paint(CONCRETE, 0.8, 0).move(0, TOWER.top + 5, -TOWER.depth / 2 - 2, () => m.box(22, 9, 16))
      m.paint(WHITE, 0.5, 0.2).rod([0, TOWER.top + 8, -TOWER.depth / 2], [0, TOWER.top + 44, -TOWER.depth / 2], [0.9, 0.12], 8)
      m.paint(RED, 0.4, 0, 9).move(0, TOWER.top + 44, -TOWER.depth / 2, () => m.ball(1, 8, 10))
      helipad(m, 0.62, ARM.floors[8] * FLOOR + 1)
    })
  }, shadow)
  site.add(walls.build(), facade, shadow)

  signs.add('hospital', shift(0, TOWER.foot + 0.6, 8.1), 27, 2.4)
  signs.add('emergency', shift(0, 10.4, -long + 5.7), 11, 3)

  const heart = site.add(heartCard(HOSPITAL_HEART), light)
  heart.applyMatrix4(shift(0, HEART_HIGH, 6))
  heart.renderOrder = 8
  site.everyFrame(() => { light.uniforms.uSqueeze.value = throb((air.uTime.value * RESTING) % 1) })
  site.halos.shine(v(0, HEART_HIGH, 14).applyMatrix4(matrix), 95, [0.7, 0.05, 0.14])

  const line = (points: readonly THREE.Vector3[]) => points.map((point) => point.clone().applyMatrix4(matrix))
  site.tubes.bend(line(archLine(WALL, 9.5, 4.3, 4.2)), CANDLE, { radius: 0.2, power: 1.6 })
  for (const side of [-1, 1]) {
    site.tubes.bend(line([v(side * WALL, 0.4, 4.2), v(side * WALL, 9.5, 4.2)]), CANDLE, { radius: 0.2, power: 1.6 })
    // A line of light along the edge of every roof.
    const edge = ARM.floors.flatMap((floors, i) => [i, i + 1].map((at) => onArm(lerp(ARM.from, ARM.to, at / ARM.pieces) * side, -2.6, floors * FLOOR + 0.6)))
    site.tubes.bend(line(edge), CANDLE, { radius: 0.22, power: 1.2 })
  }
}
