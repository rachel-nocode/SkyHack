import * as THREE from 'three'
import { Rng } from '../../sim/rng'
import type { Modeler } from '../modeling'
import { BANDED, RIBBED, STOREY, WARDS, wholeWindows, type WallBuilder } from './facade'
import { WARM_LAMP, WHITE } from './paint'
import { boxy, floorAt, GARDEN, roundTower, shaft, slab, terrace, type TowerPlan } from './towers'

/** What stands on top of the atrium: a block of stone ribs with trees on its roof, and two towers that frame the way in, with a ring of light between them. */

/** Half as wide as the whole building, and the edge of the opening for the road. */
const HALF_WIDTH = 50
const OPENING = 18.4
/** Heights over the road, in metres. */
const LINTEL = 30
const ROOF = 39
const RING = 86
const BRIDGE = 120
const TOWERS = [
  { side: -1, top: 178, gardens: [66, 142] },
  { side: 1, top: 150, gardens: [98] },
] as const
/** Where the towers stand on the roof, and how big they are. Z points back towards the riders who are coming. */
const TOWER = { x: 31, z: 36, width: 33, depth: 50 } as const

/** `middle` is the spot on the road half way through the hall, which is `half` metres long to either side, and `seenFrom` is where riders look up at it. */
export function raiseAtriumTowers(walls: WallBuilder, props: Modeler, middle: THREE.Matrix4, half: number, seenFrom: THREE.Vector3): void {
  const rng = new Rng(1430)
  const right = new THREE.Vector3().setFromMatrixColumn(middle, 0)
  const road = middle.elements[13]
  const over = (height: number, step?: number) => floorAt(road + height, step)
  const plan = (x: number, z: number, width: number, depth: number, look: Pick<TowerPlan, 'style' | 'seed' | 'tint'>, top = over(ROOF)): TowerPlan => {
    const spot = new THREE.Vector3(x, 0, z).applyMatrix4(middle)
    return { x: spot.x, z: spot.z, radius: Math.hypot(width, depth) / 2, turn: Math.atan2(right.z, right.x), width, depth, top, seenFrom, ...look }
  }

  const stone = { style: RIBBED, seed: 0.37, tint: 0.7 }
  const block = (x: number, width: number, from: number) => {
    const piece = plan(x, 0, width, half * 2, stone)
    shaft(walls, props, piece, boxy(piece, 1, from, piece.top, []), rng)
  }
  const aside = HALF_WIDTH - OPENING
  block(OPENING + aside / 2, aside, road - 90)
  block(-OPENING - aside / 2, aside, road - 90)
  block(0, OPENING * 2, over(LINTEL))
  const roof = plan(0, 0, HALF_WIDTH * 2, half * 2, stone)
  terrace(props, roof, boxy(roof, 1, over(LINTEL), roof.top, []), 7, rng)

  const plaster = { style: BANDED, seed: 0.61, tint: 0.7 }
  for (const { side, top, gardens } of TOWERS) {
    const tower = plan(side * TOWER.x, TOWER.z, TOWER.width, TOWER.depth, { ...plaster, seed: 0.5 + side * 0.13 }, over(top))
    roundTower(walls, props, tower, { twist: 0, taper: 0.16, square: 3.2 }, roof.top, gardens.map((floor) => over(floor, GARDEN.high)), rng)
  }

  // A hall of light from one tower to the other, with trees on top.
  const link = plan(0, TOWER.z, TOWER.x * 2 - 18, 15, { style: WARDS, seed: 0.2, tint: 0.5 }, over(BRIDGE) + STOREY * 2)
  const hall = boxy(link, 1, over(BRIDGE), link.top, [])
  const inner = hall.ring(hall.from, -1.2)
  walls.storey(inner, hall.ring(hall.to, -1.2), [link.style, link.seed, link.tint], false, wholeWindows(inner, link.style, false))
  slab(props.paint(WHITE, 0.55, 0), hall.ring(hall.from + 0.2), 1.1)
  terrace(props, link, hall, 6, rng)

  props.at(middle.clone().multiply(new THREE.Matrix4().makeTranslation(0, RING, TOWER.z + 6)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), () => {
    props.paint(WHITE, 0.45, 0.1).spin([[11, -1.2], [12.8, -1.2], [12.8, 1.2], [11, 1.2], [11, -1.2]], 56)
    props.paint(WARM_LAMP, 0.4, 0, 6).spin([[10.96, 0.9], [10.96, -0.9]], 56)
    props.spin([[11.3, -1.22], [12.4, -1.22]], 56)
  })
}
