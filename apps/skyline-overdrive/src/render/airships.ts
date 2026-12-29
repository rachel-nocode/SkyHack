import * as THREE from 'three'
import { air } from './atmosphere'
import { Modeler } from './modeling'
import { roadMatrix } from './ribbon'
import { SignFaces, type SignId } from './signs'

/** Slow airships with glowing adverts, so the sky is never empty. */

interface Route {
  s: number
  x: number
  h: number
  turn: number
  sign: SignId
}

const ROUTES: readonly Route[] = [
  { s: 640, x: -150, h: 62, turn: 0.75, sign: 'boardHotel' },
  { s: 1330, x: 170, h: 88, turn: -0.9, sign: 'boardRadio' },
  { s: 3620, x: 120, h: 58, turn: -0.7, sign: 'boardTow' },
  { s: 4420, x: -130, h: 46, turn: 0.8, sign: 'boardNoodle' },
]

function airshipModel(): THREE.BufferGeometry {
  const m = new Modeler()
  const hull = [[-31, 0.5], [-29, 3.4], [-24, 6], [-15, 8], [-3, 8.8], [10, 8], [21, 5.6], [28, 2.8], [31, 0.4]]
  m.paint(6, 0.42, 0.15).loft(hull.map(([z, r]) => ({ z, y: 0, halfWidth: r, halfHeight: r })), 28)
  m.paint(4, 0.45, 0.1).loft([[-20.5, 7], [-18, 7.62]].map(([z, r]) => ({ z, y: 0, halfWidth: r + 0.06, halfHeight: r + 0.06 })), 28, false)
  m.paint(1, 0.5, 0.4).loft([
    { z: -7, y: -9.2, halfWidth: 0.7, halfHeight: 0.8, square: 3 }, { z: -5.5, y: -9.6, halfWidth: 1.5, halfHeight: 1.5, square: 3.5 },
    { z: 5, y: -9.5, halfWidth: 1.5, halfHeight: 1.4, square: 3.5 }, { z: 7.5, y: -9, halfWidth: 0.6, halfHeight: 0.7, square: 3 },
  ], 16)
  m.paint(5, 0.4, 0, 2.2).mirror(() => m.move(1.5, -9.4, 0, () => m.box(0.08, 0.7, 8)))
  m.paint(4, 0.5, 0.1)
  for (const roll of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    m.place([0, 0, 0], [0, 0, roll], () => m.plate([[19, 5], [27, 11.5], [32, 11.5], [30, 1]], 0.4))
  }
  m.paint(4, 0.4, 0, 8).move(0, -11.3, 0, () => m.ball(0.4, 6, 8))
  return m.build()
}

export interface Airships {
  group: THREE.Group
  /** Moves them along, and brings them back if a photo hid them. */
  update: () => void
  dispose: () => void
}

export function createAirships(structure: THREE.Material, signMaterial: THREE.Material): Airships {
  const group = new THREE.Group()
  const model = airshipModel()
  const used: THREE.BufferGeometry[] = [model]
  const ships = ROUTES.map(({ s, x, h, turn, sign }) => {
    const ship = new THREE.Group()
    const faces = new SignFaces()
    for (const side of [1, -1]) {
      const matrix = new THREE.Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(side * 8.95, 0.2, -2)
      faces.add(sign, matrix, 25, 1.25)
    }
    const screens = faces.build()
    used.push(screens)
    ship.add(new THREE.Mesh(model, structure), new THREE.Mesh(screens, signMaterial))
    const base = roadMatrix(s, x, h, undefined, true).multiply(new THREE.Matrix4().makeRotationY(turn))
    base.decompose(ship.position, ship.quaternion, ship.scale)
    group.add(ship)
    return { ship, home: ship.position.clone(), nose: new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion) }
  })
  return {
    group,
    update: () => {
      group.visible = true
      const time = air.uTime.value
      ships.forEach(({ ship, home, nose }, i) => {
        ship.position.copy(home).addScaledVector(nose, Math.sin(time * 0.02 + i) * 60)
        ship.position.y += Math.sin(time * 0.3 + i * 2) * 1.5
      })
    },
    dispose: () => used.forEach((geometry) => geometry.dispose()),
  }
}
