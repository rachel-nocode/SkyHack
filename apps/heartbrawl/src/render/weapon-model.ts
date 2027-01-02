import * as THREE from 'three'
import { TAU } from '../sim/math'
import type { WeaponId } from '../sim/moves'
import { Modeler } from './modeling'

/** Weapons start at the fist and run along -Z. */

const STEEL = 0
const WRAP = 1
const DARK = 2
const HOT = 3
/** Chain links are drawn as copies, where slot 0 means "use this copy's own colour". */
const LINK = 4

export const WEAPON_COLORS = ['#aeb6bd', '#b7402c', '#1b1e22', '#ff4f9a', '#aeb6bd'] as const

/** How far the business end is from the fist, in metres. */
export const WEAPON_LENGTH: Record<WeaponId, number> = { pipe: 0.86, hammer: 0.84, chain: 1.55, blade: 0.98 }

export const CHAIN_LINKS = 11

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function pipe(m: Modeler): void {
  m.paint(STEEL, 0.34, 0.95).tube([v(0, 0, 0.14), v(0, 0, -0.74)], 0.021, 12)
  m.paint(WRAP, 0.85, 0).tube([v(0, 0, 0.12), v(0, 0, -0.1)], 0.026, 12)
  // A pipe elbow and collar on the end give it weight.
  m.paint(STEEL, 0.4, 0.9)
  m.tube([v(0, 0, -0.68), v(0, 0, -0.78)], 0.034, 12)
  m.tube([v(0, 0, -0.76), v(0, 0.012, -0.83), v(0, 0.05, -0.865), v(0, 0.1, -0.87)], 0.029, 12)
  m.paint(DARK, 0.5, 0.6).tube([v(0, 0.09, -0.87), v(0, 0.125, -0.87)], 0.036, 12)
}

function hammer(m: Modeler): void {
  m.paint(WRAP, 0.6, 0).tube([v(0, 0, 0.16), v(0, 0, -0.76)], [0.02, 0.018], 10)
  m.paint(DARK, 0.8, 0).tube([v(0, 0, 0.14), v(0, 0, -0.08)], 0.024, 10)
  m.paint(STEEL, 0.38, 0.9)
  m.move(0, 0, -0.78, () => {
    m.loft([
      { z: -0.075, y: 0, halfWidth: 0.05, halfHeight: 0.115, square: 5 }, { z: -0.06, y: 0, halfWidth: 0.062, halfHeight: 0.135, square: 5 },
      { z: 0.06, y: 0, halfWidth: 0.062, halfHeight: 0.135, square: 5 }, { z: 0.075, y: 0, halfWidth: 0.05, halfHeight: 0.115, square: 5 },
    ], 20)
    m.paint(DARK, 0.5, 0.7)
    for (const y of [-0.142, 0.142]) m.move(0, y, 0, () => m.box(0.132, 0.03, 0.132))
  })
}

function blade(m: Modeler): void {
  m.paint(DARK, 0.7, 0.1).tube([v(0, 0, 0.13), v(0, 0, -0.1)], 0.02, 10)
  m.paint(STEEL, 0.25, 0.95).move(0, 0, -0.115, () => m.box(0.03, 0.15, 0.022))
  // A long single edge that glows along the cutting side.
  m.plate([[-0.12, -0.028], [-0.8, -0.026], [-0.98, 0.034], [-0.8, 0.022], [-0.12, 0.02]], 0.011)
  m.paint(HOT, 0.4, 0, 6).plate([[-0.14, -0.034], [-0.8, -0.032], [-0.985, 0.032], [-0.8, -0.018], [-0.14, -0.02]], 0.007)
}

/** One link. The chain itself is many of these laid along a curve. */
function link(m: Modeler): void {
  const oval = Array.from({ length: 13 }, (_, i) => {
    const angle = (i / 12) * TAU
    return v(Math.cos(angle) * 0.032, 0, Math.sin(angle) * 0.058 - 0.055)
  })
  m.paint(LINK, 0.36, 0.9).tube(oval, 0.0125, 7, false)
}

/** A coil of chain, for picking up. */
export function drawCoil(m: Modeler): void {
  for (let ring = 0; ring < 3; ring += 1) {
    const radius = 0.3 - ring * 0.035
    const count = 20 - ring * 2
    for (let i = 0; i < count; i += 1) {
      const angle = ((i + ring * 0.4) / count) * TAU
      const spot: [number, number, number] = [(ring - 1) * 0.075 * Math.cos(angle * 2), Math.sin(angle) * radius, Math.cos(angle) * radius]
      m.place(spot, [-angle + Math.PI / 2, 0, i % 2 ? Math.PI / 2 : 0.2], () => link(m))
    }
  }
}

const DRAW: Record<WeaponId, (m: Modeler) => void> = { pipe, hammer, blade, chain: link }

export function drawWeapon(m: Modeler, id: WeaponId): void {
  DRAW[id](m)
}

export function buildWeapon(id: WeaponId): THREE.BufferGeometry {
  const m = new Modeler()
  drawWeapon(m, id)
  return m.build()
}
