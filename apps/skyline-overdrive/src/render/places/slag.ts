import * as THREE from 'three'
import type { Rng } from '../../sim/rng'
import type { Side } from '../../sim/rider'
import { roadMatrix, roadPoint, sweep, type SweepPart } from '../ribbon'
import { Mill } from './mill'
import { ladle, millPiece } from './mill-road'
import { MILL } from './paint'
import type { Site } from './site'

/** Where the mill tips out its waste: a black hill beside the road, with glowing streams running down it. */

/** The slope that faces the road, from the smoke up to the rails on top, then the back of the hill. */
const SLOPE: ReadonlyArray<readonly [x: number, h: number]> = [[25, -44], [31, -16], [37, -3], [45, 9], [52, 15.5]]
const BACK: ReadonlyArray<readonly [x: number, h: number]> = [[52, 15.5], [64, 15.5], [84, -44]]
const RAILS = { x: 58, h: 15.5 } as const

/** A place on the slope: `t` is 0 at the top and 1 at the bottom. */
function down(t: number): [x: number, h: number] {
  const along = (1 - t) * (SLOPE.length - 1)
  const i = Math.min(Math.floor(along), SLOPE.length - 2)
  const [ax, ah] = SLOPE[i]
  const [bx, bh] = SLOPE[i + 1]
  return [ax + (bx - ax) * (along - i), ah + (bh - ah) * (along - i)]
}

/** One stream that wanders down the slope and gets wider as it goes. */
function stream(site: Site, s: number, side: Side, wide: number, rng: Rng): void {
  const steps = 22
  const phase = rng.next() * 9
  const swing = rng.range(1.5, 4)
  const banks: [THREE.Vector3[], THREE.Vector3[]] = [[], []]
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const [x, h] = down(t)
    const middle = s + (Math.sin(t * 7 + phase) - Math.sin(phase)) * swing * t
    const half = wide * (0.5 + t * 0.9 + Math.sin(t * 19 + phase) * 0.12)
    banks.forEach((bank, k) => bank.push(roadPoint(middle + (k ? half : -half), side * (x - 0.25), h + 0.3)))
  }
  site.molten.river(...banks, 3.4)
}

/** `side` is the side of the road that the hill stands on. */
export function slagHill(site: Site, from: number, to: number, side: Side, rng: Rng): void {
  const across = (outline: ReadonlyArray<readonly [number, number]>): SweepPart => ({
    surface: [MILL.iron, 0.95, 0, 0], outline: side === 1 ? outline : outline.map(([x, h]): [number, number] => [-x, h]).reverse(),
  })
  site.add(sweep([across(SLOPE), across(BACK)], from, to, 8), site.surfaces.mill)
  for (let s = from + 14; s < to - 8; s += 19) {
    const tips = rng.chance(0.62)
    stream(site, s, side, tips ? rng.range(1.1, 1.7) : rng.range(0.4, 0.8), rng)
    const top = roadPoint(s, side * (RAILS.x - 5.4), RAILS.h + 0.4)
    millPiece(site, (mill, m) => m.at(roadMatrix(s, side * RAILS.x, RAILS.h, undefined, true).multiply(new THREE.Matrix4().makeRotationY(side === 1 ? 0 : Math.PI)), () => car(mill, tips)))
    site.surfaces.glow.shine(s, side, tips ? [5, 1.8, 0.4] : [2, 0.7, 0.14], 2.4)
    if (!tips) continue
    const lip = roadPoint(s, side * (RAILS.x - 2.9), RAILS.h + 4.3)
    const path = Array.from({ length: 7 }, (_, i) => lip.clone().lerp(top, i / 6).setY(lip.y + (top.y - lip.y) * (i / 6) ** 2))
    site.molten.pour(path, (t) => 0.75 - t * 0.2, 9)
    site.sparks.spray(top, new THREE.Vector3(0, 9, 0), 5, 34, rng)
    site.halos.shine(top, 18, [0.62, 0.21, 0.045], 1)
    site.smoke.rise(top, { width: 6, height: 46, spread: 4, drift: 26, power: 0.5 })
  }
  for (let s = from + 20; s < to; s += 38) site.halos.shine(roadPoint(s, side * 38, 0), 24, [0.3, 0.1, 0.022], 0.5)
}

/** A rail car with a pot of slag. When it tips, the pot leans over towards the road. */
function car(mill: Mill, tips: boolean): void {
  const { m } = mill
  m.paint(MILL.iron, 0.7, 0.45).move(0, 0.9, 0, () => m.box(4.6, 0.7, 7.6))
  for (const z of [-2.7, 2.7]) m.paint(MILL.oxide, 0.7, 0.35).move(0, 2.3, z, () => m.box(3.4, 2.6, 0.9))
  m.place([0, 2.9, 0], [0, 0, tips ? 1.05 : 0], () => ladle(mill, m, -1.4))
}
