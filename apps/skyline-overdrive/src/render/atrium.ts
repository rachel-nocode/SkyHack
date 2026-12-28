import * as THREE from 'three'
import { TAU } from '../sim/math'
import { Rng } from '../sim/rng'
import { ROAD_HALF_WIDTH, TUNNEL } from '../sim/track'
import type { BakedTextures } from './bake'
import { WallBuilder } from './city'
import { createStructureMaterial } from './materials'
import { Modeler } from './modeling'
import { roadMatrix, sweep, type SweepPart } from './ribbon'
import type { SignFaces } from './signs'

/** The tower the road drives straight through: a tall lit hall, ribs of light, balconies and trees. */

const COLORS = ['#d8cfc2', '#2b2724', '#b98a4a', '#4c6b34', '#5a4634', '#ffcf94', '#fff1dc', '#3a4650'] as const
const STONE = 0
const BRONZE = 1
const BRASS = 2
const LEAF = 3
const BARK = 4
const WARM = 5
const BRIGHT = 6

const WALL = 17
const FLOOR = -1.5
const CEILING = 25
const STOREYS = [4.2, 9.4, 14.6, 19.8]
const HALF_WIDTH = 50
const TOP = 165

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const HALL: SweepPart[] = [
  { surface: [STONE, 0.22, 0, 0], outline: [[ROAD_HALF_WIDTH + 0.6, FLOOR], [WALL, FLOOR]] },
  { surface: [STONE, 0.22, 0, 0], outline: [[-WALL, FLOOR], [-ROAD_HALF_WIDTH - 0.6, FLOOR]] },
  { surface: [WARM, 0.8, 0, 0.32], outline: [[WALL, FLOOR], [WALL, CEILING]] },
  { surface: [WARM, 0.8, 0, 0.32], outline: [[-WALL, CEILING], [-WALL, FLOOR]] },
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

function interior(m: Modeler): void {
  const rng = new Rng(1430)
  const length = TUNNEL.to - TUNNEL.from
  const arch = [
    v(WALL - 2.8, FLOOR, 0), v(WALL - 2.8, 16, 0), v(WALL - 3.4, 20, 0), v(WALL - 5.6, 23.6, 0), v(WALL - 9.4, 26.2, 0), v(0, 27.2, 0),
  ]
  for (let d = 5; d < length; d += 10) {
    m.at(roadMatrix(TUNNEL.from + d, 0, 0), () => {
      m.mirror(() => {
        m.paint(STONE, 0.4, 0.1).tube(arch, 0.42, 8, false)
        m.paint(BRIGHT, 0.4, 0, 3.4).tube(arch.map((p) => p.clone().add(v(-0.4, -0.12, 0.12))), 0.075, 5, false)
        m.paint(BRONZE, 0.4, 0.7)
        for (const z of [-3.4, 0, 3.4]) m.move(WALL - 0.12, (CEILING + FLOOR) / 2, z, () => m.box(0.16, CEILING - FLOOR, 0.16))
      })
    })
  }
  for (let d = 10; d < length; d += 10) {
    m.at(roadMatrix(TUNNEL.from + d, 0, 0), () => {
      if (d % 20 === 0) {
        const ring = Array.from({ length: 33 }, (_, i) => v(Math.cos((i / 32) * TAU) * 5.4, 15.5, Math.sin((i / 32) * TAU) * 5.4))
        m.paint(BRIGHT, 0.4, 0, 3).tube(ring, 0.12, 6, false)
        m.paint(BRASS, 0.3, 0.9)
        for (const [x, z] of [[5.4, 0], [-5.4, 0], [0, 5.4], [0, -5.4]]) m.rod([x, 15.6, z], [0, CEILING + 2.8, 0], 0.025, 4)
      }
      m.mirror(() => tree(m, rng))
    })
  }
}

function tree(m: Modeler, rng: Rng): void {
  const x = 12
  m.paint(STONE, 0.6, 0).move(x, FLOOR + 0.45, 0, () => m.box(2.2, 0.9, 2.2))
  const height = rng.range(3.2, 4.6)
  m.paint(BARK, 0.9, 0).rod([x, FLOOR + 0.8, 0], [x + rng.range(-0.3, 0.3), FLOOR + height, 0], [0.16, 0.09], 7)
  m.paint(LEAF, 0.85, 0)
  for (let i = 0; i < 7; i += 1) {
    const size = rng.range(0.7, 1.35)
    m.move(x + rng.range(-1, 1), FLOOR + height + rng.range(-0.4, 1.5), rng.range(-1, 1), () => m.ball([size, size * 0.8, size], 6, 9))
  }
}

/** Frame around the opening at each end of the hall. */
function portal(m: Modeler, end: 1 | -1): void {
  m.at(new THREE.Matrix4().makeTranslation(0, 0, end * 71), () => {
    m.mirror(() => {
      m.paint(STONE, 0.55, 0).move(WALL + 1.6, 9, 0, () => m.box(4.4, 42, 4))
      m.paint(BRIGHT, 0.4, 0, 3.2).move(WALL - 0.7, 11, end * 2.02, () => m.box(0.22, 30, 0.1))
    })
    m.paint(STONE, 0.55, 0).move(0, CEILING + 3.6, 0, () => m.box(WALL * 2 + 7.6, 6, 4))
    m.paint(BRIGHT, 0.4, 0, 3.2).move(0, CEILING + 0.9, end * 2.02, () => m.box(WALL * 2 - 1.2, 0.22, 0.1))
  })
}

export interface Atrium {
  group: THREE.Group
  dispose: () => void
}

export function createAtrium(textures: BakedTextures, facade: THREE.Material, signs: SignFaces): Atrium {
  const material = createStructureMaterial(COLORS, textures.concrete)
  const group = new THREE.Group()
  const middle = roadMatrix((TUNNEL.from + TUNNEL.to) / 2, 0, 0, undefined, true)

  const hall = new THREE.Mesh(sweep(HALL, TUNNEL.from - 1, TUNNEL.to + 1, 6), material)
  const m = new Modeler()
  interior(m)
  m.at(middle, () => {
    portal(m, 1)
    portal(m, -1)
    m.paint(BRONZE, 0.7, 0.3).move(0, TOP + 0.4, 0, () => m.box(HALF_WIDTH * 2 + 1.4, 0.9, 141.4))
    m.paint(STONE, 0.8, 0).move(0, TOP + 4, 0, () => m.box(HALF_WIDTH * 1.2, 7, 84))
  })
  const details = new THREE.Mesh(m.build(), material)

  const walls = new WallBuilder()
  const block = (left: number, right: number, low: number, high: number, style: number) => {
    const at = (y: number) => [[left, 70], [right, 70], [right, -70], [left, -70]].map(([x, z]) => v(x, y, z).applyMatrix4(middle))
    walls.storey(at(low), at(high), [style, 0.37, 0.75], false)
  }
  block(-HALF_WIDTH, -WALL - 1.4, -90, CEILING + 5, 0)
  block(WALL + 1.4, HALF_WIDTH, -90, CEILING + 5, 0)
  block(-HALF_WIDTH, HALF_WIDTH, CEILING + 5, TOP, 0)
  const shell = new THREE.Mesh(walls.build(), facade)

  signs.add('atriumName', middle.clone().multiply(new THREE.Matrix4().makeTranslation(0, CEILING + 3.7, 73.1)), 26, 1.2)
  group.add(hall, details, shell)
  return {
    group,
    dispose: () => {
      for (const mesh of [hall, details, shell]) mesh.geometry.dispose()
      material.dispose()
    },
  }
}
