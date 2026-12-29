import * as THREE from 'three'
import type { Side } from '../../sim/rider'
import { ROAD_HALF_WIDTH } from '../../sim/track'
import type { Modeler } from '../modeling'
import { roadMatrix } from '../ribbon'
import { AMBER, CONCRETE, COOL_LAMP, DARK_STEEL, STEEL } from './paint'
import type { SignId } from './sign-art'
import type { SignFaces } from './signs'
import type { Site } from './site'

/** Everything that holds up a sign. */

const EDGE = ROAD_HALF_WIDTH

/** A frame over the road with signs hung on it. `glow` is how brightly they are lit. */
export function gantry(site: Site, s: number, faces: ReadonlyArray<{ id: SignId; x: number; width: number }>, glow = 0.35): void {
  site.piece((m) => drawGantry(m, site.signs, s, faces, glow))
}

function drawGantry(m: Modeler, signs: SignFaces, s: number, faces: ReadonlyArray<{ id: SignId; x: number; width: number }>, glow: number): void {
  const matrix = roadMatrix(s, 0, 0)
  m.at(matrix, () => {
    const reach = EDGE + 1.1
    m.paint(STEEL, 0.45, 0.8)
    m.mirror(() => {
      m.rod([reach, -1.2, 0], [reach, 8.4, 0], [0.2, 0.17], 10)
      m.paint(CONCRETE, 0.85, 0).move(reach, 0.1, 0, () => m.box(0.9, 1.5, 0.9))
      m.paint(STEEL, 0.45, 0.8)
    })
    for (const [h, z] of [[7.1, -0.45], [8.3, -0.45], [7.1, 0.45], [8.3, 0.45]]) m.rod([-reach, h, z], [reach, h, z], 0.075, 6)
    const bays = 10
    for (let i = 0; i < bays; i += 1) {
      const a = -reach + (reach * 2 * i) / bays
      const b = -reach + (reach * 2 * (i + 1)) / bays
      const [low, high] = i % 2 ? [7.1, 8.3] : [8.3, 7.1]
      for (const z of [-0.45, 0.45]) m.rod([a, low, z], [b, high, z], 0.045, 5)
      m.rod([a, 7.1, -0.45], [a, 7.1, 0.45], 0.04, 5)
    }
  })
  for (const { id, x, width } of faces) {
    const face = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, 7.75, 0.66))
    const height = signs.add(id, face, width, glow)
    m.at(face, () => m.paint(DARK_STEEL, 0.6, 0.4).move(0, 0, -0.05, () => m.box(width + 0.16, height + 0.16, 0.07)))
  }
}

/** A screen on a mast beside the road, turned towards the riders. */
function drawBillboard(m: Modeler, signs: SignFaces, s: number, side: Side, id: SignId): void {
  const width = 15
  const matrix = roadMatrix(s, side * (EDGE + 13), 9, undefined, true).multiply(new THREE.Matrix4().makeRotationY(side * -0.42))
  const height = signs.add(id, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.45)), width, 1.3)
  m.at(matrix, () => {
    m.paint(DARK_STEEL, 0.5, 0.6).box(width + 0.7, height + 0.7, 0.8)
    m.paint(STEEL, 0.5, 0.7).rod([0, -height / 2, -0.8], [0, -90, -0.8], [0.7, 1.2], 12)
    m.move(0, 0, -0.6, () => m.box(2.4, height * 0.8, 0.5))
  })
}

/** All billboards of a road in one model. */
export function billboards(site: Site, boards: ReadonlyArray<readonly [s: number, side: Side, id: SignId]>): void {
  site.piece((m) => {
    for (const [s, side, id] of boards) drawBillboard(m, site.signs, s, side, id)
  })
}

/** A gate over the start and the finish. */
export function gate(site: Site, s: number, id: SignId): void {
  const matrix = roadMatrix(s, 0, 0)
  site.piece((m) => m.at(matrix, () => {
    m.mirror(() => {
      m.paint(DARK_STEEL, 0.45, 0.7).move(EDGE + 1.9, 5.2, 0, () => m.box(1.5, 13.4, 1.8))
      m.paint(COOL_LAMP, 0.4, 0, 2.6).move(EDGE + 1.1, 5.2, 0.6, () => m.box(0.08, 11, 0.16))
      m.paint(COOL_LAMP, 0.4, 0, 2.6).move(EDGE + 1.1, 5.2, -0.6, () => m.box(0.08, 11, 0.16))
    })
    m.paint(DARK_STEEL, 0.45, 0.7).move(0, 10.4, 0, () => m.box(EDGE * 2 + 5.4, 3, 1.5))
    m.paint(AMBER, 0.4, 0, 2.6).move(0, 8.8, 0.5, () => m.box(EDGE * 2 + 2.2, 0.1, 0.2))
  }))
  site.signs.add(id, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 10.4, 0.8)), 19, 1.1)
}
