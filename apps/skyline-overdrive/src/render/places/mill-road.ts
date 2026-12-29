import * as THREE from 'three'
import type { Side } from '../../sim/rider'
import { ROAD_HALF_WIDTH } from '../../sim/track'
import { Modeler } from '../modeling'
import { roadMatrix, roadPoint, type Placement } from '../ribbon'
import { FIRELIGHT, FOOT, Mill } from './mill'
import { MILL } from './paint'
import type { Site } from './site'

/** The parts of the mill that the road runs under and between: pipes, bridges, cranes, ovens and burning vents. */

const EDGE = ROAD_HALF_WIDTH
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Draws one solid model with the mill's own kit and paint. */
export function millPiece(site: Site, draw: (mill: Mill, m: Modeler) => void, material = site.surfaces.mill): void {
  site.piece((m) => draw(new Mill(site, m), m), {}, material)
}

interface Pipe {
  x: number
  h: number
  radius: number
  slot: number
}

/** Metres from one hop of a pipe to the next, and the shape of a hop: how far along it is, and how much of its height it has there. */
const HOPS = 72
const HOP: ReadonlyArray<readonly [along: number, rise: number]> = [
  [0, 0], [0.9, 0.06], [1.5, 0.3], [1.7, 0.7], [2.3, 0.94], [3.2, 1], [8.8, 1], [9.7, 0.94], [10.3, 0.7], [10.5, 0.3], [11.1, 0.06], [12, 0],
]

/** Fat pipes that follow the road on trestles. Every pipe hops up now and then, to leave itself room to grow when it gets hot. */
export function pipeRun(site: Site, from: number, to: number, side: Side): void {
  const pipes: Pipe[] = [
    { x: EDGE + 4.6, h: 0.3, radius: 0.85, slot: MILL.oxide }, { x: EDGE + 6.6, h: 0.1, radius: 0.55, slot: MILL.soot }, { x: EDGE + 8.6, h: 2.6, radius: 1.15, slot: MILL.rust },
  ]
  const stretch = HOPS * 2
  for (let start = from; start < to; start += stretch) {
    const end = Math.min(start + stretch, to)
    millPiece(site, (_, m) => {
      pipes.forEach(({ x, h, radius, slot }, i) => {
        const at = (s: number, rise = 0) => roadPoint(s, side * x, h + rise * 2.8)
        const path = [at(start)]
        const joints: number[] = []
        for (let hop = start + 8 + i * 21; hop + 12 < end; hop += HOPS) {
          for (let s = hop - HOPS + 21; s < hop - 1; s += 9) {
            if (s <= start) continue
            path.push(at(s))
            joints.push(path.length - 1)
          }
          for (const [along, rise] of HOP) path.push(at(hop + along, rise))
        }
        path.push(at(end))
        m.paint(slot, 0.6, 0.35).tube(path, radius, 14, false)
        for (const joint of joints) flange(m, path[joint], path[joint + 1], radius)
      })
    })
  }
  const trestle = new Modeler()
  const mill = new Mill(site, trestle)
  trestle.paint(MILL.iron, 0.7, 0.4)
  mill.beam([-2.8, -0.6, 0], [2.8, -0.6, 0], 0.5).beam([0.8, 1.3, 0], [3.4, 1.3, 0], 0.5)
  mill.beam([-2.6, FOOT, 0], [-2.6, -0.6, 0], 0.7).beam([3.2, FOOT, 0], [3.2, 1.3, 0], 0.7)
  trestle.paint(MILL.lamp, 0.4, 0, 5).move(-2.8, 0.1, 0, () => trestle.box(0.3, 0.3, 0.5))
  const placements: Placement[] = []
  for (let s = from + 6; s < to; s += 18) placements.push({ s, matrix: roadMatrix(s, side * (EDGE + 6.6), 0, undefined, true).multiply(new THREE.Matrix4().makeRotationY(side === 1 ? 0 : Math.PI)) })
  site.copies(trestle.build(), site.surfaces.mill, placements, 420, 30)
}

/** Where two lengths of pipe are bolted together. */
function flange(m: Modeler, at: THREE.Vector3, next: THREE.Vector3, radius: number): void {
  const along = next.clone().sub(at).normalize().multiplyScalar(0.13)
  m.tube([at.clone().sub(along), at.clone().add(along)], radius * 1.17, 14)
}

/** Room that every bridge over the road leaves for riders in the air. */
const CLEAR = 9.4
const LEG = EDGE + 11.5

/** A steel bridge full of pipes across the road. */
export function pipeBridge(site: Site, s: number): void {
  millPiece(site, (mill, m) => m.at(roadMatrix(s, 0, 0, undefined, true), () => {
    m.paint(MILL.oxide, 0.7, 0.35)
    for (const z of [-2.4, 2.4]) {
      for (const y of [CLEAR, CLEAR + 4.6]) mill.beam([-LEG - 3, y, z], [LEG + 3, y, z], 0.7)
      const bays = 9
      for (let i = 0; i <= bays; i += 1) {
        const x = -LEG + (i * LEG * 2) / bays
        mill.beam([x, CLEAR, z], [x, CLEAR + 4.6, z], 0.45)
        if (i < bays) mill.beam([x, i % 2 ? CLEAR : CLEAR + 4.6, z], [x + (LEG * 2) / bays, i % 2 ? CLEAR + 4.6 : CLEAR, z], 0.42)
      }
    }
    m.mirror(() => {
      for (const z of [-2.4, 2.4]) mill.beam([LEG, FOOT, z], [LEG, CLEAR + 4.6, z], 1.1)
    })
    const pipes: Array<[y: number, z: number, radius: number, slot: number]> = [
      [CLEAR + 1.4, -1.1, 1, MILL.rust], [CLEAR + 1.1, 1.2, 0.62, MILL.soot], [CLEAR + 5.7, 0.9, 1.15, MILL.rust], [CLEAR + 5.4, -1.5, 0.66, MILL.hazard],
    ]
    for (const [y, z, radius, slot] of pipes) {
      // Round the corner at each end, and down into the smoke.
      const corner = Array.from({ length: 6 }, (_, i) => v(LEG + 7 + Math.sin((i / 5) * (Math.PI / 2)) * 4, y - 4 + Math.cos((i / 5) * (Math.PI / 2)) * 4, z))
      const half = [...corner, v(LEG + 11, FOOT, z)]
      m.paint(slot, 0.6, 0.35).tube([...half.map((p) => p.clone().setX(-p.x)).reverse(), ...half], radius, 14)
      for (const x of [-LEG - 5, -8, 8, LEG + 5]) flange(m, v(x, y, z), v(x + 1, y, z), radius)
    }
    // Hazard stripes for tall trucks, and lamps that light the road below.
    stripes(m, LEG * 2 - 1, CLEAR + 0.1, 2.85)
    m.paint(MILL.lamp, 0.4, 0, 7)
    for (const x of [-7.2, -3.6, 0, 3.6, 7.2]) m.move(x, CLEAR - 0.55, 0, () => m.box(1.9, 0.14, 0.7))
  }))
}

/** A beam across the road, painted black and yellow. */
function stripes(m: Modeler, wide: number, y: number, z: number): void {
  const count = Math.round(wide / 1.5)
  for (let i = 0; i < count; i += 1) {
    m.paint(i % 2 ? MILL.hazard : MILL.iron, 0.6, 0.1).move((i + 0.5 - count / 2) * (wide / count), y, z, () => m.box(wide / count, 1, 0.3))
  }
}

/** A crane that straddles the road with a ladle of molten steel on its hook. */
export function ladleCrane(site: Site, s: number, aside = 0): void {
  millPiece(site, (mill, m) => m.at(roadMatrix(s, 0, 0, undefined, true), () => {
    const high = 21
    m.paint(MILL.hazard, 0.6, 0.25)
    for (const z of [-3, 3]) mill.beam([-LEG - 1, high, z], [LEG + 1, high, z], 1.3, 2.6)
    m.paint(MILL.iron, 0.7, 0.4)
    m.mirror(() => {
      for (const z of [-1, 1]) mill.beam([LEG + 1.5, FOOT, z * 5.4], [LEG - 0.5, high - 1.2, z * 3], 1.2)
      mill.beam([LEG, 6, -4.4], [LEG, 6, 4.4], 0.8)
    })
    m.paint(MILL.oxide, 0.6, 0.35).move(aside, high + 2.1, 0, () => m.box(5, 2.2, 7.6))
    mill.lamps(3.4, high + 0.6, 6)
    m.move(aside, 0, 0, () => {
      m.paint(MILL.soot, 0.5, 0.6)
      for (const x of [-1.9, 1.9]) m.rod([x, 14.6, 0], [x * 0.8, high, 0], 0.13, 6)
      ladle(mill, m, 11.2)
    })
    stripes(m, LEG * 2 - 2, high - 0.2, 3.75)
    site.halos.shine(m.spot(aside, 14.4, 0), 17, [0.8, 0.3, 0.07], 0.4)
  }))
}

/** A bucket of molten steel, its rim at 3.4 metres over `bottom`. */
export function ladle(mill: Mill, m: Modeler, bottom: number): void {
  m.move(0, bottom, 0, () => {
    m.paint(MILL.iron, 0.75, 0.4)
    mill.round([[0.01, 0], [1.75, 0], [2.15, 3.4], [1.85, 3.4], [1.8, 2.9]], 22)
    m.paint(MILL.rust, 0.7, 0.4)
    for (const [radius, y] of [[1.84, 0.7], [2.02, 2.2]]) mill.hoop(radius, y, 0.2, 0.45, 22)
    m.paint(MILL.hot, 0.4, 0, 11).move(0, 3.05, 0, () => mill.round([[1.9, 0], [0.01, 0.05]], 22))
    m.paint(MILL.iron, 0.6, 0.5)
    for (const side of [-1, 1]) m.move(side * 2.2, 2.6, 0, () => m.box(0.7, 0.9, 0.9))
  })
}

/** Posts beside the road that burn off gas. */
export function vents(site: Site, spots: ReadonlyArray<readonly [s: number, side: Side]>): void {
  const m = new Modeler()
  m.paint(MILL.iron, 0.7, 0.4).rod([0, -2.4, 0], [0, 2.5, 0], [0.4, 0.26], 8)
  m.paint(MILL.hazard, 0.6, 0.2).rod([0, 1.5, 0], [0, 2, 0], 0.42, 8)
  m.paint(MILL.iron, 0.6, 0.5).tube([v(0, 2.4, 0), v(0, 2.9, 0)], [0.34, 0.62], 10)
  m.paint(MILL.hot, 0.4, 0, 8).tube([v(0, 2.84, 0), v(0, 2.93, 0)], 0.5, 10)
  site.copies(m.build(), site.surfaces.mill, spots.map(([s, side]) => {
    const at = roadPoint(s, side * (EDGE + 2.2), 2.9)
    site.fire.rise(at, { width: 1.5, height: 6.5, spread: 1.7, drift: 0.8 })
    site.halos.shine(at.clone().add(v(0, 1.6, 0)), 9, [0.55, 0.19, 0.045], 1)
    site.surfaces.glow.shine(s, side, [9, 3.4, 0.8], 1)
    return { s, matrix: roadMatrix(s, side * (EDGE + 2.2), 0, undefined, true) }
  }), 500, 20)
}

/** A long wall of coke ovens beside the road. Every door glows around its edges, and some stand open. */
export function ovens(site: Site, from: number, to: number, side: Side, x = 21): void {
  const wide = 3.2
  const oven = (open: boolean) => {
    const m = new Modeler()
    m.paint(MILL.rust, 0.9, 0).move(6, -42, 0, () => m.box(12, 96, wide))
    m.paint(MILL.iron, 0.7, 0.4)
    for (const z of [-wide / 2, wide / 2]) m.move(-0.35, 0, z, () => m.box(0.9, 12, 0.5))
    m.move(-0.6, 6.2, 0, () => m.box(2.4, 0.5, wide))
    m.move(-0.6, -5.4, 0, () => m.box(2.4, 0.5, wide))
    if (open) m.paint(MILL.hot, 0.4, 0, 8).move(-0.1, 0.2, 0, () => m.box(0.4, 10, wide - 1))
    else {
      m.paint(MILL.hot, 0.4, 0, 4.5).move(-0.06, 0.2, 0, () => m.box(0.2, 10.2, wide - 0.9))
      m.paint(MILL.iron, 0.75, 0.3).move(-0.3, 0.2, 0, () => m.box(0.5, 9.7, wide - 1.5))
      for (const y of [-3, 0.2, 3.4]) m.paint(MILL.hazard, 0.6, 0.2).move(-0.62, y, 0, () => m.box(0.2, 0.5, wide - 1.3))
    }
    m.paint(MILL.oxide, 0.7, 0.3).rod([3, 5.6, 0], [3, 10.4, 0], 0.55, 8)
    return m.build()
  }
  const closed: Placement[] = []
  const open: Placement[] = []
  let count = 0
  for (let s = from; s < to; s += wide) {
    const matrix = roadMatrix(s, side * x, 0, undefined, true).multiply(new THREE.Matrix4().makeRotationY(side === 1 ? 0 : Math.PI))
    const wideOpen = count % 6 === 2
    ;(wideOpen ? open : closed).push({ s, matrix })
    site.surfaces.glow.shine(s, side, wideOpen ? [9, 3.2, 0.6] : [1.3, 0.45, 0.08], 1.3)
    if (wideOpen) site.halos.shine(roadPoint(s, side * (x - 1.5), 1), 11, FIRELIGHT, 0.8)
    if (count % 5 === 0) site.fire.rise(roadPoint(s, side * (x + 3), 10.3), { width: 1.6, height: 7, spread: 1.6, drift: 1.4 })
    if (count % 9 === 4) site.smoke.rise(roadPoint(s, side * (x + 4), 7), { width: 5, height: 42, spread: 4, drift: 22, power: 0.55 })
    count += 1
  }
  site.copies(oven(false), site.surfaces.mill, closed, 700, 40)
  site.copies(oven(true), site.surfaces.mill, open, 700, 40)
}
