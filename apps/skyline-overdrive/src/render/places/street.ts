import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { Rng } from '../../sim/rng'
import type { Side } from '../../sim/rider'
import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import { Modeler } from '../modeling'
import { roadMatrix, roadPoint, sweep } from '../ribbon'
import { BASE, WallBuilder, type Facade } from './facade'
import { BLADES, ICONS } from './neon-art'
import { HUES, NEON, type NeonHue, type TubeStyle } from './neon-tubes'
import { STREET_PAINT as PAINT } from './paint'
import type { SignId } from './sign-art'
import type { Site } from './site'
import { FLATS, OFFICES, PODS, SCREEN, SHOPS_TOP, STREET } from './street-walls'

/** Streets so narrow that the buildings stand right beside the road, with everything that hangs on them. */

const EDGE = ROAD_HALF_WIDTH
const PAVEMENT = -0.5
const DEEP = 17
/** Widths that a whole number of shops fits into. */
const WIDTHS = [16.2, 21.6, 21.6, 27] as const
/** One model for every this many metres of street. */
const CHUNK = 260

export interface StreetPlan {
  seed: number
  /** Where the buildings stand right up against the road. */
  spans: readonly Span[]
}

interface Block {
  s: number
  side: Side
  wide: number
  /** Metres from the middle of the road to the wall. */
  front: number
  top: number
  style: number
  seed: number
  hue: NeonHue
}

type Point = readonly [x: number, y: number, z: number]
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const keys = <T extends string>(list: Record<T, unknown>) => Object.keys(list) as T[]

/** The space of one building: x runs from the middle of the road outwards, y up from the road, z back towards the riders. */
class Plot {
  readonly block: Block
  readonly site: Site
  readonly m: Modeler
  private readonly walls: WallBuilder
  private readonly ground: THREE.Matrix4
  private readonly matrix: THREE.Matrix4

  constructor(site: Site, m: Modeler, walls: WallBuilder, block: Block) {
    this.site = site
    this.m = m
    this.walls = walls
    this.block = block
    // Where the road leans, the pavement on this side lies higher or lower than the middle of the road.
    this.ground = roadMatrix(block.s, 0, roadPoint(block.s, block.side * block.front, 0).y - roadPoint(block.s, 0, 0).y, undefined, true)
    this.matrix = this.ground.clone().multiply(new THREE.Matrix4().makeScale(block.side, 1, 1))
  }

  at([x, y, z]: Point): THREE.Vector3 {
    return v(x, y, z).applyMatrix4(this.matrix)
  }

  /** Draws with the modelling kit around one spot. */
  put([x, y, z]: Point, draw: (m: Modeler) => void): void {
    this.m.at(this.matrix, () => this.m.move(x, y, z, () => draw(this.m)))
  }

  box(middle: Point, wide: number, tall: number, deep: number): void {
    this.put(middle, (m) => m.box(wide, tall, deep))
  }

  /** A wall between two corners of the building, seen from outside. */
  wall([ax, az]: [number, number], [bx, bz]: [number, number], low: number, high: number, facade: Facade, across = Math.hypot(bx - ax, bz - az)): void {
    const middle = this.at([this.block.front + DEEP / 2, 0, 0])
    const out = this.at([(ax + bx) / 2, 0, (az + bz) / 2]).sub(middle)
    // Square to the wall: whatever runs along it does not count.
    const along = this.at([bx, 0, bz]).sub(this.at([ax, 0, az])).normalize()
    out.addScaledVector(along, -out.dot(along)).setY(0).normalize()
    // Letters have to read from left to right for somebody who stands in front of it.
    const forwards = out.z * along.x - out.x * along.z > 0
    this.walls.panel(
      [this.at([ax, low, az]), this.at([bx, low, bz]), this.at([bx, high, bz]), this.at([ax, high, az])], [out, out],
      forwards ? [0, across] : [across, 0], [low + STREET, high + STREET], facade,
    )
  }

  /** A sign that hangs square to the wall, so it faces the riders. */
  sign(id: SignId, [x, y, z]: Point, width: number, glow: number): number {
    return this.site.signs.add(id, this.ground.clone().setPosition(this.at([x, y, z])), width, glow)
  }

  tube(points: readonly Point[], hue: NeonHue, style?: TubeStyle): void {
    this.site.tubes.bend(points.map((point) => this.at(point)), NEON[hue], style)
  }
}

/** A slab in front of the wall on every floor, some with a lit rail. */
function balconies(plot: Plot, rng: Rng): void {
  const { block: { front, wide, top, hue }, m } = plot
  const lit = rng.chance(0.4)
  for (let y = SHOPS_TOP + 0.5; y < top - 3; y += 3.2) {
    m.paint(PAINT.wall, 0.85, 0)
    plot.box([front - 0.6, y, 0], 1.2, 0.2, wide * 0.94)
    m.paint(PAINT.dark, 0.6, 0.3)
    plot.box([front - 1.16, y + 0.55, 0], 0.08, 0.95, wide * 0.94)
    if (lit && y < 46) plot.tube([[front - 1.22, y + 0.02, wide * 0.47], [front - 1.22, y + 0.02, -wide * 0.47]], hue, { radius: 0.04, power: 0.5 })
  }
}

/** Fins from the shops to the roof, with light running up the outer ones. */
function fins(plot: Plot, rng: Rng): void {
  const { block: { front, wide, top, hue }, m } = plot
  const count = Math.round(wide / 4)
  const middle = (SHOPS_TOP + top) / 2
  m.paint(PAINT.steel, 0.5, 0.5)
  for (let i = 0; i <= count; i += 1) plot.box([front - 0.3, middle, (i / count - 0.5) * wide], 0.7, top - SHOPS_TOP, 0.24)
  const chase = rng.chance(0.5) ? rng.range(0.5, 1.1) : 0
  for (const z of [-0.5, 0.5]) plot.tube([[front - 0.7, SHOPS_TOP + 0.4, z * wide], [front - 0.7, top, z * wide]], hue, { radius: 0.09, chase })
}

/** Rooms like boxes on a shelf. */
function shelves(plot: Plot): void {
  const { block: { front, wide, top }, m } = plot
  m.paint(PAINT.wall, 0.7, 0.1)
  for (let y = SHOPS_TOP + 0.4; y < top; y += 3.3) plot.box([front - 0.3, y, 0], 0.6, 0.36, wide)
  const count = Math.round(wide / 3.3)
  for (let i = 0; i <= count; i += 1) plot.box([front - 0.24, (SHOPS_TOP + top) / 2, (i / count - 0.5) * wide], 0.48, top - SHOPS_TOP, 0.3)
}

/** The frame of a wall that is one big screen. */
function frame(plot: Plot): void {
  const { block: { front, wide, top, hue }, m } = plot
  const [low, high] = [SHOPS_TOP + 1, top - 1]
  m.paint(PAINT.dark, 0.5, 0.5)
  for (const y of [low, high]) plot.box([front - 0.4, y, 0], 0.9, 0.9, wide)
  for (const z of [-0.5, 0.5]) plot.box([front - 0.4, (low + high) / 2, z * (wide - 0.9)], 0.9, high - low, 0.9)
  const [z, x] = [wide / 2 - 0.2, front - 0.9]
  plot.tube([[x, low, z], [x, high, z], [x, high, -z], [x, low, -z], [x, low, z]], hue, { radius: 0.09, chase: 0.8 })
}

const DRESSING: Record<number, (plot: Plot, rng: Rng) => void> = { [FLATS]: balconies, [OFFICES]: fins, [PODS]: shelves, [SCREEN]: frame }

/** A roof edge, and the clutter that every old roof collects. */
function roof(plot: Plot, rng: Rng): void {
  const { block: { front, wide, top, hue }, m } = plot
  const middle = front + DEEP / 2
  m.paint(PAINT.dark, 0.8, 0.1)
  plot.box([middle, top + 0.3, 0], DEEP + 0.8, 1.2, wide + 0.8)
  plot.box([middle + 2, top + 2.4, rng.range(-3, 3)], 7, 3.4, 6)
  if (rng.chance(0.45)) {
    // A water tank on legs.
    plot.put([front + 4, top + 1, rng.range(-0.3, 0.3) * wide], (tank) => {
      tank.paint(PAINT.steel, 0.7, 0.3)
      for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) tank.move(x, 1.4, z, () => tank.box(0.24, 2.8, 0.24))
      tank.paint(PAINT.wall, 0.85, 0).place([0, 4.6, 0], [0, 0, Math.PI / 2], () => tank.spin([[0.01, -1.9], [2, -1.9], [2.1, 1.7], [0.1, 3]], 14))
    })
  }
  if (rng.chance(0.4)) {
    const high = rng.range(8, 18)
    plot.put([middle, top, 0], (mast) => mast.paint(PAINT.steel, 0.5, 0.6).rod([0, 0, 0], [0, high, 0], [0.26, 0.08], 5).paint(PAINT.warning, 0.4, 0, 8).move(0, high, 0, () => mast.ball(0.4, 5, 8)))
  }
  if (rng.chance(0.7)) {
    const [x, y, z] = [front - 0.45, top + 0.95, wide / 2 + 0.45]
    plot.tube([[front + DEEP, y, z], [x, y, z], [x, y, -z]], hue, { radius: 0.09, chase: rng.chance(0.3) ? -0.7 : 0 })
  }
}

/** Tall signs that stick out over the pavement, one above the other. */
function blades(plot: Plot, rng: Rng, from: number): void {
  const { block: { s, side, front, wide, top }, site, m } = plot
  let y = from
  while (y < Math.min(top - 4, 52)) {
    const round = rng.chance(0.3)
    const width = round ? rng.range(2.6, 3.4) : rng.range(2.1, 3)
    const id = rng.pick(round ? keys(ICONS) : keys(BLADES))
    const hue: NeonHue = round ? ICONS[id as keyof typeof ICONS] : BLADES[id as keyof typeof BLADES]
    const x = front - width / 2 - 0.7
    const z = (rng.chance(0.5) ? 0.42 : rng.range(-0.3, 0.3)) * wide
    const tall = width * (round ? 1 : 640 / 170)
    const middle = y + tall / 2
    if (middle + tall / 2 > top + 3) return
    plot.sign(id, [x, middle, z + 0.36], width, 2)
    m.paint(PAINT.dark, 0.5, 0.4)
    plot.box([x, middle, z], width + 0.24, tall + 0.24, 0.6)
    for (const up of [0.3, -0.3]) plot.box([front - 0.4, middle + tall * up, z], 1, 0.2, 0.2)
    site.halos.shine(plot.at([x, middle, z + 0.8]), tall * 0.62 + 2.4, NEON[hue].map((value) => value * 0.2) as unknown as typeof NEON.pink)
    if (y < 16) site.glow.shine(s - z, side, NEON[hue].map((value) => value * 7) as unknown as typeof NEON.pink, 0.8)
    y += tall + rng.range(1.5, 9)
  }
}

/** The shops: a roof over their windows, with a line of light along its edge. */
function shops(plot: Plot, rng: Rng): void {
  const { block: { s, side, front, wide, hue }, site, m } = plot
  m.paint(rng.chance(0.5) ? PAINT.awning : PAINT.dark, 0.7, 0.1)
  plot.box([front - 0.8, SHOPS_TOP + 0.05, 0], 1.7, 0.22, wide)
  plot.tube([[front - 1.68, SHOPS_TOP + 0.02, wide / 2], [front - 1.68, SHOPS_TOP + 0.02, -wide / 2]], hue, { radius: 0.06, flicker: rng.chance(0.12) ? rng.range(0.1, 1) : 0 })
  for (let z = -wide / 2 + 2.7; z < wide / 2; z += 5.4) site.glow.shine(s - z, side, [1.3, 0.72, 0.5], 1.6)
}

function build(plot: Plot, rng: Rng, before: number): void {
  const { front, wide, top, style, seed, hue } = plot.block
  const tint = (HUES.indexOf(hue) + 0.5) / HUES.length
  const half = wide / 2
  plot.wall([front, half], [front, -half], BASE - 20, top, [style, seed, tint], style === SCREEN ? 24 : wide)
  for (const z of [half, -half]) plot.wall([front, z], [front + DEEP, z], BASE - 20, top, [style === SCREEN ? OFFICES : style, seed, tint])
  shops(plot, rng)
  DRESSING[style](plot, rng)
  roof(plot, rng)
  if (style !== SCREEN) blades(plot, rng, rng.range(7.5, 11))
  // Riders see the side of a building that stands taller than the one before it.
  if (top > before + 12) {
    const id = rng.pick(keys(ICONS))
    const width = 8.5
    const y = before + 7.5
    plot.sign(id, [front + 6, y, half + 0.7], width, 1.8)
    plot.m.paint(PAINT.dark, 0.5, 0.4)
    plot.box([front + 6, y, half + 0.3], width + 0.5, width + 0.5, 0.6)
    plot.site.halos.shine(plot.at([front + 6, y, half + 2]), 11, NEON[ICONS[id]].map((value) => value * 0.16) as unknown as typeof NEON.pink)
  }
}

/** Warm air from below the pavement. */
export function steam(site: Site, from: number, to: number, gap = 74): void {
  for (let s = from, i = 0; s < to; s += gap, i += 1) {
    const side = i % 2 ? 1 : -1
    site.smoke.rise(roadPoint(s, side * (EDGE + 2.4), PAVEMENT), { width: 1.7, height: 9 + (i % 3) * 3, spread: 3.4, drift: 3, power: 0.42 })
  }
}

/** Both sides of every street. */
export function buildStreets(site: Site, { seed, spans }: StreetPlan): void {
  const { surfaces } = site
  surfaces.rooms.open()
  const rng = new Rng(seed)
  const chunks = new Map<number, { m: Modeler; walls: WallBuilder }>()
  for (const { from, to } of spans) {
    site.add(sweep([-1, 1].map((side) => ({
      surface: [PAINT.dark, 0.3, 0.1, 0] as const, outline: side === 1 ? [[EDGE + 0.6, PAVEMENT], [EDGE + 12, PAVEMENT]] as const : [[-EDGE - 12, PAVEMENT], [-EDGE - 0.6, PAVEMENT]] as const,
    })), from, to, 8), surfaces.street, { receive: true })
    for (const side of [-1, 1] as const) {
      let s = from
      let before = 0
      while (s < to - 14) {
        const wide = rng.pick(WIDTHS)
        const tall = rng.chance(0.34)
        const kind = rng.next()
        const style = kind < 0.36 ? FLATS : kind < 0.62 ? OFFICES : kind < 0.86 ? PODS : SCREEN
        const block: Block = {
          s: s + wide / 2, side, wide, front: EDGE + rng.range(5, 8), style, seed: rng.next(), hue: rng.pick(HUES),
          // A poster has to fit on every screen.
          top: style === SCREEN ? rng.range(29, 42) : tall ? rng.range(60, 118) : rng.range(17, 50),
        }
        const key = Math.floor(s / CHUNK)
        const chunk = chunks.get(key) ?? { m: new Modeler(0.8), walls: new WallBuilder() }
        chunks.set(key, chunk)
        build(new Plot(site, chunk.m, chunk.walls, block), rng, before)
        before = block.top
        s += wide + (rng.chance(0.22) ? rng.range(2.5, 5) : 0.15)
      }
    }
  }
  for (const { m, walls } of chunks.values()) {
    site.add(walls.build(), surfaces.streetWalls)
    site.add(m.build(), surfaces.street, { receive: true })
  }
}

/** A corridor high over the road, from one building to the one across. */
export function skyBridge(site: Site, s: number, low: number, hue: NeonHue, tall = 5): void {
  const matrix = roadMatrix(s, 0, low, undefined, true)
  const half = EDGE + 7.5
  const deep = 6
  const walls = new WallBuilder()
  for (const end of [1, -1]) {
    const at = (x: number, y: number) => v(x, y, (end * deep) / 2).applyMatrix4(matrix)
    const out = v(0, 0, end).transformDirection(matrix)
    walls.panel([at(-half, 0), at(half, 0), at(half, tall), at(-half, tall)], [out, out], [0, half * 2], [STREET + SHOPS_TOP + 0.4, STREET + SHOPS_TOP + 0.4 + tall], [OFFICES, s % 1, (HUES.indexOf(hue) + 0.5) / HUES.length])
    for (const y of [-0.3, tall + 0.3]) site.tubes.bend([at(-half, y), at(half, y)].map((point) => point.addScaledVector(out, 0.5)), NEON[hue], { radius: 0.08, chase: y < 0 ? 0.9 * end : 0 })
  }
  site.add(walls.build(), site.surfaces.streetWalls)
  site.piece((m) => m.at(matrix, () => {
    m.paint(PAINT.dark, 0.6, 0.3)
    for (const y of [-0.25, tall + 0.25]) m.move(0, y, 0, () => m.box(half * 2, 0.6, deep + 0.8))
    m.paint(PAINT.lamp, 0.4, 0, 5)
    for (const x of [-6, -2, 2, 6]) m.move(x, -0.6, 0, () => m.box(1.6, 0.1, 0.5))
  }), {}, site.surfaces.street)
}

/** Rings of light over the road, one after the other, with pulses that race through them. */
export function lightTunnel(site: Site, from: number, to: number, hues: readonly NeonHue[], gap = 13): void {
  const x = EDGE + 1.9
  const high = 11.4
  const round = 3.6
  const corner = (side: number, turn: number): Point => [side * (x - round + Math.sin(turn) * round), high - round + Math.cos(turn) * round, 0]
  const bends = [0, 1, 2, 3, 4].map((i) => (i / 4) * (TAU / 4))
  const path: Point[] = [[-x, -0.6, 0], ...bends.toReversed().map((turn) => corner(-1, turn)), ...bends.map((turn) => corner(1, turn)), [x, -0.6, 0]]
  const count = Math.round((to - from) / gap)
  site.piece((m) => {
    for (let i = 0; i <= count; i += 1) {
      const matrix = roadMatrix(from + i * gap, 0, 0)
      const hue = hues[Math.floor((i / (count + 1)) * hues.length)]
      m.paint(PAINT.dark, 0.5, 0.5).at(matrix, () => m.tube(path.map((point) => v(...point)), 0.26, 6, false))
      const lit = (scale: number, z: number) => path.map(([px, y]) => v(px * scale, y * scale, z).applyMatrix4(matrix))
      site.tubes.bend(lit(0.985, 0.24), NEON[hue], { radius: 0.12, power: 1.1, chase: i % 2 ? 1.2 : -1.2 })
      for (const side of [-1, 1] as const) site.glow.shine(from + i * gap, side, NEON[hue].map((value) => value * 6) as unknown as typeof NEON.pink, 0.8)
    }
  }, {}, site.surfaces.street)
}

/** Paper lanterns on strings across the street. */
export function lanterns(site: Site, from: number, to: number, hues: readonly NeonHue[], gap = 19): void {
  const lantern = new Modeler()
  lantern.paint(PAINT.tinted, 0.7, 0, 3.4).ball([0.42, 0.5, 0.42], 6, 10)
  lantern.paint(PAINT.dark, 0.6, 0.2)
  for (const y of [-0.5, 0.5]) lantern.move(0, y, 0, () => lantern.box(0.3, 0.1, 0.3))
  const reach = EDGE + 5
  const placements = []
  for (let s = from, row = 0; s < to; s += gap, row += 1) {
    const hue = NEON[hues[row % hues.length]]
    const spot = (t: number) => roadPoint(s + Math.sin(t * 2.2 + row) * 1.6, t * reach, 9.8 + t * t * 3.4)
    site.tubes.bend(Array.from({ length: 13 }, (_, i) => spot(i / 6 - 1)), NEON.amber, { radius: 0.02, power: 0.25 })
    for (let i = 0; i < 13; i += 1) {
      const at = spot((i + 0.5) / 6.5 - 1)
      placements.push({ s, matrix: new THREE.Matrix4().setPosition(at.x, at.y - 0.62, at.z), tint: new THREE.Color(...hue).lerp(new THREE.Color(1, 0.5, 0.16), i % 2 ? 0.75 : 0.1) })
    }
  }
  site.copies(lantern.build(), site.surfaces.street, placements, 420, 20)
}
