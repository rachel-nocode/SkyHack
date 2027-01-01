import * as THREE from 'three'
import { middleOf, WAYS } from '../../sim/powers'
import { ROAD_HALF_WIDTH, TRACK_START } from '../../sim/track'
import type { Modeler } from '../modeling'
import { roadMatrix } from '../ribbon'
import { AMBER, CONCRETE, DARK_STEEL, RED, STEEL, WARM_LAMP } from './paint'
import type { SignId } from './sign-art'
import type { Site } from './site'

/** The gates between the areas: two towers with a steel door hung high between them. What moves the doors lives in `../gates.ts`. */

const EDGE = ROAD_HALF_WIDTH
/** Where the gate at the start of an area stands. The player has only just come through it. */
export const ENTRY = TRACK_START + 7
/** The door, and how far it hangs above the road while it is open. */
export const DOOR = { width: EDGE * 2 + 1.6, height: 7.8, thick: 1.1, lift: 9.4 } as const
/** The towers carry rails for the door to slide in, and a winch on top. */
const TOWER = { x: EDGE + 2.6, wide: 3, deep: 4.2, high: 19.5 } as const
const HEADER = { low: 8, high: 10.8 } as const
/** The six-sided signs that hang in it, one over each way through: from how high up, how high they are, and how far in front of the middle. */
export const SIGN = { low: 4.05, high: 3.2, out: 2.05 } as const

function tower(m: Modeler, body: number): void {
  const { x, wide, deep, high } = TOWER
  m.paint(body, 0.55, 0.3).move(x, high / 2 - 4, 0, () => m.box(wide, high + 8, deep))
  // Heavy buttresses make it read as something that was built to stop trucks.
  m.paint(CONCRETE, 0.85, 0).move(x + 0.5, 0.2, 0, () => m.box(wide + 1.6, 5.4, deep + 1.8))
  m.paint(STEEL, 0.45, 0.7)
  for (const z of [-deep / 2 - 0.12, deep / 2 + 0.12]) {
    for (let y = 4; y < high; y += 3.1) m.move(x, y, z, () => m.box(wide + 0.3, 0.55, 0.3))
  }
  m.paint(STEEL, 0.4, 0.8)
  for (const z of [-0.85, 0.85]) m.move(x - wide / 2 - 0.16, high / 2, z, () => m.box(0.4, high, 0.36))
  m.paint(AMBER, 0.4, 0, 3)
  for (const z of [-deep / 2 - 0.3, deep / 2 + 0.3]) m.move(x - wide / 2 + 0.35, 5.4, z, () => m.box(0.24, 4.6, 0.12))
  m.paint(RED, 0.4, 0, 7).move(x, high + 0.7, 0, () => m.ball(0.5, 8, 12))
}

function frame(m: Modeler, body: number): void {
  m.mirror(() => tower(m, body))
  const reach = TOWER.x * 2 - TOWER.wide
  const middle = (HEADER.low + HEADER.high) / 2
  // The door slides between two beams, so there is one on each side of it.
  for (const side of [-1, 1]) {
    m.paint(body, 0.5, 0.3).move(0, middle, side * 1.5, () => m.box(reach, HEADER.high - HEADER.low, 0.9))
    m.paint(WARM_LAMP, 0.4, 0, 3.4)
    for (const x of [-6, -2, 2, 6]) m.move(x, HEADER.low - 0.08, side * 1.5, () => m.box(2.2, 0.1, 0.5))
  }
  m.paint(STEEL, 0.5, 0.6).move(0, TOWER.high - 0.4, 0, () => m.box(reach, 1.6, 2.4))
  m.paint(AMBER, 0.6, 0.4)
  for (const x of [-5, 5]) m.place([x, TOWER.high + 1, 0], [0, 0, 0], () => m.spin([[0.001, -0.9], [0.95, -0.9], [0.95, 0.9], [0.001, 0.9]], 20))
}

/** The plates that hold the neon for the powers, each on two rods. */
function plates(m: Modeler): void {
  const middle = SIGN.low + SIGN.high / 2
  const corners = Array.from({ length: 6 }, (_, i): [number, number] => {
    const angle = (i * Math.PI) / 3
    return [(Math.cos(angle) * SIGN.high) / Math.sqrt(3), (Math.sin(angle) * SIGN.high) / Math.sqrt(3)]
  })
  for (const way of WAYS.keys()) {
    const x = middleOf(way)
    // Plates are cut facing the side, and hung facing the riders.
    m.paint(DARK_STEEL, 0.45, 0.5).place([x, middle, SIGN.out], [0, -Math.PI / 2, 0], () => m.plate(corners, 0.16))
    m.paint(STEEL, 0.4, 0.8)
    for (const side of [-0.7, 0.7]) m.rod([x + side, SIGN.low + SIGN.high - 0.06, SIGN.out - 0.1], [x + side, HEADER.low + 0.3, SIGN.out - 0.1], 0.07, 8)
  }
}

/** `ahead` is what riders read on their way in, and `behind` what can be read from the other side. `body` is the paint. */
export function tollGate(site: Site, s: number, ahead: SignId, behind?: SignId, body = DARK_STEEL, powers = false): void {
  const matrix = roadMatrix(s, 0, 0, undefined, true)
  site.piece((m) => m.at(matrix, () => {
    frame(m, body)
    if (powers) plates(m)
  }), { cast: true })
  const face = (id: SignId, turn: number) => site.signs.add(
    id, matrix.clone().multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(0, 9.45, 2)), 16.4, 1.2,
  )
  face(ahead, 0)
  if (behind) face(behind, Math.PI)
}

/** The gate the player came through, and the one that ends the area. There are powers in it, unless it is the `last`. */
export function areaGates(site: Site, before: SignId, after: SignId, last?: number): void {
  tollGate(site, ENTRY, before, before)
  tollGate(site, site.track.course.length, after, undefined, last, last === undefined)
}
