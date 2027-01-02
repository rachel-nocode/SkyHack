import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { Rng } from '../../sim/rng'
import type { Modeler } from '../modeling'
import { BANDED, BASE, PUNCHED, RIBBED, STOREY, WARDS, wholeWindows, windowOf, type Facade, type WallBuilder } from './facade'
import { CONCRETE, COOL_LAMP, DARK_STEEL, LEAF, RED, STEEL, WARM_LAMP, WHITE } from './paint'

/** Towers that stand in the clouds: their walls, the gardens cut into them, balconies, ribs, and whatever is on the roof. */

export interface Plot {
  x: number
  z: number
  radius: number
}

export interface TowerPlan extends Plot {
  turn: number
  width: number
  depth: number
  top: number
  style: number
  seed: number
  tint: number
  /** The nearest spot on the road, if that is close enough for riders to get a good look. */
  seenFrom?: THREE.Vector3
}

/** The outline of the walls at one height, grown by `out` metres. */
type Ring = (y: number, out?: number) => THREE.Vector3[]

/** One piece of a tower, from one height to another. Round ones bend on the way up, so their walls take a few steps. */
interface Body {
  from: number
  to: number
  ring: Ring
  smooth: boolean
  steps: number
  /** The floors where a garden is cut out of it. */
  gardens: readonly number[]
}

export const GARDEN = { high: STOREY * 2, deep: 3.6 } as const
const UP = new THREE.Vector3(0, 1, 0)

/** The footprint of a building at one height. */
export function outline(plan: TowerPlan, sides: number, square: number, scale: number, twist: number, y: number, out = 0): THREE.Vector3[] {
  const angle = plan.turn + twist
  const c = Math.cos(angle)
  const k = Math.sin(angle)
  const halfWidth = plan.width * 0.5 * scale + out
  const halfDepth = plan.depth * 0.5 * scale + out
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * TAU
    const bend = (value: number) => Math.sign(value) * Math.pow(Math.abs(value), 2 / square)
    const px = (sides === 4 ? Math.cos(a) * Math.SQRT2 : bend(Math.cos(a))) * halfWidth
    const pz = (sides === 4 ? Math.sin(a) * Math.SQRT2 : bend(Math.sin(a))) * halfDepth
    return new THREE.Vector3(plan.x + px * c - pz * k, y, plan.z + px * k + pz * c)
  })
}

export const floorAt = (y: number, step = STOREY) => BASE + Math.round((y - BASE) / step) * step

/** One side of an outline, and the way it faces. */
interface Side {
  a: THREE.Vector3
  b: THREE.Vector3
  out: THREE.Vector3
  index: number
}

/** The sides that can be seen from the road. */
function seenSides({ seenFrom }: TowerPlan, ring: THREE.Vector3[]): Side[] {
  return ring.map((a, index) => {
    const b = ring[(index + 1) % ring.length]
    return { a, b, index, out: b.clone().sub(a).cross(UP).negate().setY(0).normalize() }
  }).filter(({ a, out }) => {
    if (!seenFrom) return false
    const away = seenFrom.clone().sub(a).setY(0)
    return away.dot(out) > away.length() * -0.35
  })
}

/** A flat sheet in the shape of the tower, with its upper side at the height of the ring. */
export function slab(props: Modeler, ring: THREE.Vector3[], thick: number): void {
  const under = ring.map((point) => point.clone().setY(point.y - thick))
  props.face([...ring].reverse()).face(under)
  ring.forEach((a, i) => {
    const j = (i + 1) % ring.length
    props.face([under[j], under[i], a, ring[j]])
  })
}

/** Draws against a wall: X runs along it, Y goes up and Z comes out of it. */
function against(props: Modeler, { out }: Side, at: THREE.Vector3, draw: () => void): void {
  props.at(new THREE.Matrix4().makeBasis(UP.clone().cross(out), UP, out).setPosition(at), draw)
}

/** A clump of leaves: a ball that nobody would call round. */
function leaves(props: Modeler, at: THREE.Vector3, [wide, high]: readonly [number, number], rng: Rng): void {
  const rows = Array.from({ length: 5 }, (_, i) => {
    const up = (i / 4 - 0.5) * Math.PI
    const ragged = i === 0 || i === 4 ? 0 : 0.2
    return Array.from({ length: 7 }, (_, j) => {
      const around = ((j + (i % 2) * 0.5) / 7) * TAU
      const size = 1 + rng.range(-ragged, ragged)
      return new THREE.Vector3(Math.cos(up) * Math.cos(around) * wide, Math.sin(up) * high, -Math.cos(up) * Math.sin(around) * wide).multiplyScalar(size).add(at)
    })
  })
  props.paint(LEAF, 0.95, 0).grid(rows, { loop: true })
}

/** A slim tree that stays in shape by itself, or one that spreads out over a bare trunk. */
function tree(props: Modeler, foot: THREE.Vector3, tall: number, rng: Rng): void {
  const at = (high: number, aside = 0) => foot.clone().add(new THREE.Vector3(rng.range(-aside, aside), high * tall, rng.range(-aside, aside)))
  if (rng.chance(0.45)) {
    leaves(props, at(0.36), [tall * 0.15, tall * 0.36], rng)
    leaves(props, at(0.68), [tall * 0.11, tall * 0.32], rng)
    return
  }
  props.paint(DARK_STEEL, 0.95, 0).rod(foot.toArray(), at(0.6).toArray(), [0.17, 0.1], 5)
  for (const [high, wide] of [[0.58, 0.25], [0.7, 0.28], [0.86, 0.19]]) leaves(props, at(high, tall * 0.13), [tall * wide, tall * wide * 0.62], rng)
}

/** Hedges with a tree here and there, along the edge of a roof or a garden. */
function greenery(props: Modeler, plan: TowerPlan, ring: THREE.Vector3[], tall: number, rng: Rng): void {
  for (const { a, b } of seenSides(plan, ring)) {
    const count = Math.max(1, Math.round(a.distanceTo(b) / 2.4))
    for (let i = 0; i < count; i += 1) {
      const foot = a.clone().lerp(b, (i + rng.range(0.25, 0.75)) / count)
      if (rng.chance(0.34)) tree(props, foot, tall * rng.range(0.66, 1), rng)
      else leaves(props, foot, [rng.range(1.1, 1.6), rng.range(0.7, 1.25)], rng)
    }
  }
}

/** A floor without outer walls: a hall full of light, set back behind a row of trees. */
function garden(walls: WallBuilder, props: Modeler, plan: TowerPlan, { ring, smooth }: Body, y: number, rng: Rng): void {
  const top = y + GARDEN.high
  const inner = ring(y, -GARDEN.deep)
  walls.storey(inner, ring(top, -GARDEN.deep), [WARDS, plan.seed, plan.tint], smooth, wholeWindows(inner, WARDS, smooth))
  props.paint(WHITE, 0.55, 0)
  slab(props, ring(y + 0.2, 0.4), 0.7)
  slab(props, ring(top + 0.2, 0.4), 0.7)
  const feet = ring(y, -0.9)
  const heads = ring(top, -0.9)
  feet.forEach((foot, i) => {
    if (smooth && i % 3 > 0) return
    props.rod(foot.toArray(), heads[i].toArray(), 0.32, 6)
  })
  greenery(props, plan, ring(y + 0.2, -0.9), GARDEN.high * 0.8, rng)
}

/** One balcony, with its floor at the height of the storey. */
function balcony(props: Modeler, wide: number, deep: number): void {
  const x = wide / 2
  const p = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz)
  const [low, high] = [-0.22, 1.05]
  props.face([p(-x, low, deep), p(x, low, deep), p(x, high, deep), p(-x, high, deep)])
  props.face([p(x, low, deep), p(x, low, 0), p(x, high, 0), p(x, high, deep)])
  props.face([p(-x, low, 0), p(-x, low, deep), p(-x, high, deep), p(-x, high, 0)])
  props.face([p(-x, low, 0), p(x, low, 0), p(x, low, deep), p(-x, low, deep)])
  props.face([p(-x, 0, deep), p(x, 0, deep), p(x, 0, 0), p(-x, 0, 0)])
  props.face([p(x, 0, deep - 0.1), p(-x, 0, deep - 0.1), p(-x, high, deep - 0.1), p(x, high, deep - 0.1)])
}

/** Balconies two windows wide, in a pattern that climbs round the building. */
function balconies(props: Modeler, plan: TowerPlan, { from, to, ring, smooth, gardens }: Body, rng: Rng): void {
  const eye = plan.seenFrom!.y
  const every = rng.pick([2, 3])
  const climb = rng.pick([1, every - 1])
  props.paint(rng.pick([WHITE, WHITE, DARK_STEEL]), 0.6, 0)
  for (let y = floorAt(Math.max(from + 3, eye - 34)); y < Math.min(to - 5, eye + 90); y += STOREY) {
    if (gardens.some((floor) => y > floor - 4 && y < floor + GARDEN.high + 1)) continue
    const storey = Math.round((y - BASE) / STOREY)
    for (const side of seenSides(plan, ring(y))) {
      const { a, b, index } = side
      const long = a.distanceTo(b)
      const windows = smooth ? 2 : Math.round(long / windowOf(plan.style))
      const slots = Math.floor(windows / 2)
      for (let slot = 0; slot < slots; slot += 1) {
        if ((slot + (smooth ? index : 0) + storey * climb) % every > 0) continue
        const middle = (slot * 2 + 1 + (windows - slots * 2) / 2) / windows
        against(props, side, a.clone().lerp(b, middle), () => balcony(props, (long * 2) / windows - (smooth ? 0 : 0.5), 1.6))
      }
    }
  }
}

/** Fins that run up the walls, `every` so many windows, from the clouds to the roof. */
function fins(props: Modeler, plan: TowerPlan, { from, to, ring, smooth, steps, gardens }: Body, every: number, [wide, deep]: readonly [number, number]): void {
  const stops = [from, ...gardens.flatMap((floor) => [floor, floor + GARDEN.high]), to]
  for (let i = 0; i < stops.length; i += 2) {
    const count = smooth ? Math.max(1, Math.round((steps * (stops[i + 1] - stops[i])) / (to - from))) : 1
    const heights = Array.from({ length: count + 1 }, (_, k) => THREE.MathUtils.lerp(stops[i], stops[i + 1], k / count))
    heights.slice(1).forEach((high, k) => {
      const upper = ring(high)
      for (const side of seenSides(plan, ring(heights[k]))) {
        const windows = Math.round(side.a.distanceTo(side.b) / windowOf(plan.style))
        const places = smooth ? [0] : Array.from({ length: Math.ceil(windows / every) + 1 }, (_, n) => Math.min(1, (n * every) / windows))
        if (smooth && side.index % 2 > 0) continue
        const [c, d] = [upper[side.index], upper[(side.index + 1) % upper.length]]
        for (const t of places) {
          const foot = side.a.clone().lerp(side.b, t)
          const head = c.clone().lerp(d, t)
          const along = UP.clone().cross(side.out).multiplyScalar(wide / 2)
          const reach = side.out.clone().multiplyScalar(deep)
          const corner = (base: THREE.Vector3, way: number, out: number) => base.clone().addScaledVector(along, way).addScaledVector(reach, out)
          props.face([corner(foot, -1, 1), corner(foot, 1, 1), corner(head, 1, 1), corner(head, -1, 1)])
          props.face([corner(foot, 1, 1), corner(foot, 1, 0), corner(head, 1, 0), corner(head, 1, 1)])
          props.face([corner(foot, -1, 0), corner(foot, -1, 1), corner(head, -1, 1), corner(head, -1, 0)])
        }
      }
    })
  }
}

/** Walls all the way up, except where the gardens are. */
export function shaft(walls: WallBuilder, props: Modeler, plan: TowerPlan, body: Body, rng: Rng): void {
  const { from, to, ring, smooth, steps, gardens } = body
  const facade: Facade = [plan.style, plan.seed, plan.tint]
  const spans = wholeWindows(ring(from), plan.style, smooth)
  const heights = Array.from({ length: steps + 1 }, (_, i) => THREE.MathUtils.lerp(from, to, i / steps))
    .filter((y) => gardens.every((floor) => y < floor || y > floor + GARDEN.high))
    .concat(gardens.flatMap((floor) => [floor, floor + GARDEN.high]))
    .sort((a, b) => a - b)
  heights.slice(1).forEach((high, i) => {
    const low = heights[i]
    if (gardens.includes(low)) garden(walls, props, plan, body, low, rng)
    else walls.storey(ring(low), ring(high), facade, smooth, spans)
  })
  if (!plan.seenFrom) return
  if (plan.style === PUNCHED) balconies(props, plan, body, rng)
  if (plan.style === RIBBED) fins(props.paint(CONCRETE, 0.7, 0), plan, body, 4, [0.4, 0.6])
  if (plan.style === BANDED && rng.chance(0.6)) fins(props.paint(WHITE, 0.6, 0), plan, body, 1, [0.5, 0.9])
}

/** Floors for a garden or two, where riders look up at them. */
function pickGardens({ seenFrom }: TowerPlan, from: number, to: number, rng: Rng): number[] {
  const floors: number[] = []
  if (!seenFrom || rng.chance(0.2)) return floors
  let y = Math.max(from + 12, seenFrom.y + rng.range(-6, 24))
  while (y < Math.min(to - 14, seenFrom.y + 80)) {
    floors.push(floorAt(y, GARDEN.high))
    y += rng.range(22, 46)
  }
  return floors
}

/** A flat step with a white edge, and trees all along it. */
export function terrace(props: Modeler, plan: TowerPlan, { to, ring }: Body, tall: number, rng: Rng): void {
  props.paint(WHITE, 0.6, 0)
  slab(props, ring(to + 0.3, 0.35), 0.9)
  greenery(props, plan, ring(to + 0.3, -1), tall, rng)
}

/** Everything on the roof: a rim, plant rooms, a mast and a line of light, and trees where riders can look down on it. */
function crown(props: Modeler, plan: TowerPlan, { to, ring }: Body, scale: number, rng: Rng): void {
  props.paint(DARK_STEEL, 0.7, 0.2)
  slab(props, ring(to + 0.4, 0.15), 0.7)
  if (rng.chance(0.42)) {
    // Light line around the roof edge.
    props.paint(rng.chance(0.6) ? WARM_LAMP : COOL_LAMP, 0.4, 0, 1.5)
    slab(props, ring(to + 0.68, 0.2), 0.28)
  }
  if (plan.seenFrom && to < plan.seenFrom.y + 6) {
    props.paint(WHITE, 0.6, 0)
    slab(props, ring(to + 0.72, -0.9), 0.3)
    greenery(props, plan, ring(to + 0.72, -2.4), 5, rng)
  }
  props.at(new THREE.Matrix4().makeRotationY(-plan.turn).setPosition(plan.x, to, plan.z), () => {
    const wide = plan.width * scale
    props.paint(CONCRETE, 0.85, 0).move(0, 1.9, 0, () => props.box(wide * 0.5, 3.6, plan.depth * scale * 0.46))
    if (rng.chance(0.5)) {
      const height = rng.range(9, 26)
      props.paint(STEEL, 0.4, 0.8).rod([wide * 0.12, 2, 0], [wide * 0.12, height, 0], [0.32, 0.06], 6)
      props.paint(RED, 0.4, 0, 7).move(wide * 0.12, height, 0, () => props.ball(0.42, 6, 8))
    }
  })
}

/** A body with four sharp corners. */
export function boxy(plan: TowerPlan, scale: number, from: number, to: number, gardens: readonly number[]): Body {
  return { from, to, gardens, smooth: false, steps: 1, ring: (y, out) => outline(plan, 4, 2, scale, 0, y, out) }
}

/** Slabs that step back on the way up, with trees on every step. */
function steppedTower(walls: WallBuilder, props: Modeler, plan: TowerPlan, tiers: number, rng: Rng): void {
  const height = plan.top - BASE
  let from = BASE
  for (let tier = 0; tier < tiers; tier += 1) {
    const last = tier === tiers - 1
    const scale = 1 - tier * 0.19
    const to = last ? plan.top : floorAt(BASE + height * (0.62 + tier * 0.17))
    const body = boxy(plan, scale, from, to, pickGardens(plan, from, to, rng))
    shaft(walls, props, plan, body, rng)
    if (last) crown(props, plan, body, scale, rng)
    else terrace(props, plan, body, 5.5, rng)
    from = to
  }
}

/** How a rounded tower turns and gets slimmer as it climbs. 2 is a round footprint, and 5 nearly a square one. */
interface Curve {
  twist: number
  taper: number
  square: number
}

/** A rounded tower that starts to climb at `from`, with a roof on top. */
export function roundTower(walls: WallBuilder, props: Modeler, plan: TowerPlan, { twist, taper, square }: Curve, from: number, gardens: readonly number[], rng: Rng): void {
  const climbed = (y: number) => (y - from) / (plan.top - from)
  const scaleAt = (t: number) => 1 - taper * t * t
  const body: Body = {
    from, to: plan.top, gardens, smooth: true, steps: 9,
    ring: (y, out) => outline(plan, 24, square, scaleAt(climbed(y)), twist * climbed(y), y, out),
  }
  shaft(walls, props, plan, body, rng)
  crown(props, { ...plan, turn: plan.turn + twist }, body, scaleAt(1) * 0.86, rng)
}

export function raiseTower(walls: WallBuilder, props: Modeler, plan: TowerPlan, rng: Rng): void {
  const kind = rng.next()
  // What is on a tower comes out of its own dice, so a change to it never moves the rest of the city.
  const details = new Rng(Math.floor(plan.seed * 1e6))
  if (kind < 0.42) steppedTower(walls, props, plan, 1 + Math.floor(rng.next() * 3), details)
  else {
    const curve = {
      twist: kind < 0.68 ? rng.range(-1.2, 1.2) : 0,
      taper: kind < 0.68 ? 0.12 : rng.range(0.1, 0.42),
      square: rng.range(2.2, 5),
    }
    roundTower(walls, props, plan, curve, BASE, pickGardens(plan, BASE, plan.top, details), details)
  }
}
