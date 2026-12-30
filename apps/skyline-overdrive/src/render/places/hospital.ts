import * as THREE from 'three'
import { throb } from '../../sim/delivery'
import { lerp } from '../../sim/math'
import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import { air } from '../atmosphere'
import { lightHall } from '../hall-material'
import { heartCard } from '../heart-light'
import { Mirror } from '../mirror'
import { Modeler } from '../modeling'
import { roadMatrix } from '../ribbon'
import { BASE, sidesOf, WallBuilder, WARD_BAY, WARDS, type Facade } from './facade'
import { nightShift } from './night-shift'
import { CONCRETE, COOL_LAMP, RED, STEEL, WARM_LAMP, WHITE } from './paint'
import type { Site } from './site'
import { archedBeam, archLine, CANDLE } from './suspension'
import { outline, type TowerPlan } from './towers'

/** Where the story ends: a white hospital over the clouds that holds its arms out to the road, with a beating heart of light as wide as a street. */

/** What the hall is painted with. The colours come in the same order in `art/hospital.py`. */
export const HOSPITAL_COLORS = ['#efebe4', '#ff5a45', '#c9c0b4', '#b9b4ac', '#b98d5c', '#6f8f4e', '#ffe2b8', '#3fb0ac'] as const

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const EDGE = ROAD_HALF_WIDTH
/** The arch of the hall that the road rolls into: half its width, where it starts to lean in, and how much higher the middle is. */
const ARCH = { half: 12.3, low: 5, rise: 8.3 } as const
/** Metres to either side that the rooms along the hall take up. */
const ROOMS = 17.8
/** How deep the blocks beside the way in are. Further back there is nothing but the hall, so its garden rooms can see the sky. */
const FRONT = 20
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

/** Where the ambulances wait: metres to the right, metres into the hall, and how far they are turned. Their shade is part of the light in `art/hospital.py`. */
const AMBULANCES = [[-8.1, 71.5, 152], [8.3, 73.5, 24]] as const

/** Never seen, but it throws the shade of the roof on whoever rides in. The sun only gets in through the window at the far end. */
function roof(m: Modeler, long: number): void {
  const across = (z: number) => {
    const bend = Array.from({ length: 25 }, (_, i) => (i / 24) * Math.PI).map((turn) => v((ARCH.half + 0.7) * Math.cos(turn), ARCH.low + (ARCH.rise + 0.6) * Math.sin(turn), z))
    return [v(ARCH.half + 0.7, 0, z), ...bend, v(-ARCH.half - 0.7, 0, z)]
  }
  m.grid([across(0), across(-long)])
}

/** Where the road stops: the ends of its barriers, a strip of steel, and the edge of the floor it leads onto. */
function doorstep(m: Modeler): void {
  m.paint(WHITE, 0.6, 0).move(0, -10.05, 0.9, () => m.box(ARCH.half * 2, 20, 2.2))
  m.mirror(() => m.move(EDGE + 0.36, 0.42, 2.1, () => m.box(0.86, 1.4, 0.5)))
  m.paint(STEEL, 0.3, 0.8).move(0, 0, 2, () => m.box(EDGE * 2, 0.02, 0.3))
}

/** The hall itself. It comes with its own light, so all that is left to put up is what moves, and what the floor mirrors. */
function interior(site: Site, matrix: THREE.Matrix4, { from, to }: Span): void {
  const { art, quality, surfaces: { hallWalls, hallFloor, shadeOnly, ambulance, beacons } } = site
  const hall = art.halls.get('hospital')
  site.keep(lightHall(hall))
  site.add(hall.walls, hallWalls).applyMatrix4(matrix)
  const floor = site.add(hall.floor, hallFloor, { receive: true })
  floor.applyMatrix4(matrix)
  site.mirror = site.keep(new Mirror(floor, matrix.elements[13], quality.mirror))
  site.piece((m) => m.at(matrix, () => roof(m, to - from - 4)), { cast: true, receive: false }, shadeOnly)
  nightShift(site, hall.people, to - 5)
  for (const [x, along, turn] of AMBULANCES) {
    const place = matrix.clone().multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(turn)).setPosition(x, 0, -along))
    site.add(art.traffic.ambulance[0], ambulance, { cast: true, receive: true }).applyMatrix4(place)
    site.add(art.traffic['ambulance.beacons'][0], beacons).applyMatrix4(place)
  }
  site.everyFrame(() => {
    // Two quick flashes, and a rest.
    const beat = (air.uTime.value * 1.3) % 1
    beacons.paint.uShine.value = 0.25 + Math.max(Math.exp(-(((beat - 0.15) / 0.055) ** 2)), Math.exp(-(((beat - 0.38) / 0.055) ** 2))) * 1.6
  })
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
  const { track, signs, surfaces: { facade, heart: light } } = site
  const [hall] = track.course.halls
  const matrix = roadMatrix(hall.from, 0, 0, undefined, true)
  const ground = matrix.elements[13]
  const long = hall.to - hall.from
  const shift = (x: number, y: number, z: number) => matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))

  interior(site, matrix, hall)

  const shadow = { cast: true }
  const walls = new WallBuilder()
  const block = (left: number, right: number, low: number, high: number) => {
    const at = (y: number) => [[left, 0], [right, 0], [right, -FRONT], [left, -FRONT]].map(([x, z]) => v(x, y, z).applyMatrix4(matrix))
    walls.storey(at(low), at(high), LOOK, false)
  }
  const out = TOWER.width / 2 + 3
  for (const side of [-1, 1]) block(Math.min(side * ROOMS, side * out), Math.max(side * ROOMS, side * out), BASE - ground, TOWER.foot - 4)
  const heading = Math.atan2(matrix.elements[2], matrix.elements[0])
  const middle = v(0, 0, -TOWER.depth / 2 - 2).applyMatrix4(matrix)
  const plan: TowerPlan = { x: middle.x, z: middle.z, radius: 0, turn: -heading, width: TOWER.width, depth: TOWER.depth, top: 0, style: WARDS, seed: LOOK[1], tint: LOOK[2] }
  const levels = 10
  const scale = (t: number) => 1 - TOWER.taper * t * t
  const ring = (t: number) => outline(plan, 32, 4.5, scale(t), 0, ground + lerp(TOWER.foot, TOWER.top, t))
  const sides = sidesOf(ring(0))
  for (let i = 0; i < levels; i += 1) walls.storey(ring(i / levels), ring((i + 1) / levels), LOOK, true, sides)

  site.piece((m) => {
    m.at(matrix, () => {
      arms(walls, m, matrix, ground)
      doorstep(m)
      m.paint(WHITE, 0.6, 0)
      // A white frame round the way in, and a roof in front of it.
      m.mirror(() => m.move(ARCH.half + 3, TOWER.foot / 2 - 10, 1.5, () => m.box(6, TOWER.foot + 20, 5)))
      archedBeam(m, { ...ARCH, high: TOWER.foot, deep: 4 })
      m.move(0, TOWER.foot + 0.6, 8 - long / 2, () => m.box(out * 2 + 4, 3.4, long))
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
  signs.add('emergency', shift(-9.4, 4.1, -60.4), 4.2, 3)

  const heart = site.add(heartCard(HOSPITAL_HEART), light)
  heart.applyMatrix4(shift(0, HEART_HIGH, 6))
  heart.renderOrder = 8
  site.everyFrame(() => { light.uniforms.uSqueeze.value = throb((air.uTime.value * RESTING) % 1) })
  site.halos.shine(v(0, HEART_HIGH, 14).applyMatrix4(matrix), 95, [0.7, 0.05, 0.14])

  const line = (points: readonly THREE.Vector3[]) => points.map((point) => point.clone().applyMatrix4(matrix))
  site.tubes.bend(line(archLine(ARCH.half, ARCH.low, ARCH.rise, 4.2)), CANDLE, { radius: 0.2, power: 1.6 })
  for (const side of [-1, 1]) {
    site.tubes.bend(line([v(side * ARCH.half, 0.4, 4.2), v(side * ARCH.half, ARCH.low, 4.2)]), CANDLE, { radius: 0.2, power: 1.6 })
    // A line of light along the edge of every roof.
    const edge = ARM.floors.flatMap((floors, i) => [i, i + 1].map((at) => onArm(lerp(ARM.from, ARM.to, at / ARM.pieces) * side, -2.6, floors * FLOOR + 0.6)))
    site.tubes.bend(line(edge), CANDLE, { radius: 0.22, power: 1.2 })
  }
}
