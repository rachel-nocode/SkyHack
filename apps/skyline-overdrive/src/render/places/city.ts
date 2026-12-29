import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { Rng } from '../../sim/rng'
import { createFrame, type Track } from '../../sim/track'
import { CLOUD_TOP } from '../atmosphere'
import { Modeler } from '../modeling'
import { roadPoint } from '../ribbon'
import { BASE, WallBuilder, type Facade } from './facade'
import { CONCRETE, COOL_LAMP, DARK_STEEL, RED, STEEL, WARM_LAMP } from './paint'
import type { Site } from './site'

/** Towers that stand in the clouds. */

/** How close together the towers stand along one piece of road, and how far they rise over it. */
export interface District {
  until: number
  chance: number
  low: number
  high: number
}

/** Draws one kind of city, on every plot it is given. */
export interface Architect {
  /** What the walls and everything on them are made of. */
  walls: 'facade' | 'millWalls'
  paint: 'structure' | 'mill'
  raise: (walls: WallBuilder, props: Modeler, plan: TowerPlan, rng: Rng, site: Site) => void
}

/** A circle that stays empty because something special stands there. */
export interface Reserved {
  s: number
  x: number
  radius: number
}

export interface CityPlan {
  seed: number
  architect?: Architect
  reserved?: readonly Reserved[]
  districts: readonly District[]
  /** Metres from the road to the nearest tower, and how much further back the rest go. */
  setback: number
  depth: number
  /** The skyline on the horizon, fading into the haze. Heights are over the clouds. */
  far: { count: number; low: number; high: number }
}

interface Plot {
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
}

/** The footprint of a building at one height. */
export function outline(plan: TowerPlan, sides: number, square: number, scale: number, twist: number, y: number): THREE.Vector3[] {
  const angle = plan.turn + twist
  const c = Math.cos(angle)
  const k = Math.sin(angle)
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * TAU
    const bend = (value: number) => Math.sign(value) * Math.pow(Math.abs(value), 2 / square)
    const corner = sides === 4 ? Math.SQRT2 : 1
    const px = (sides === 4 ? Math.cos(a) * corner : bend(Math.cos(a))) * plan.width * 0.5 * scale
    const pz = (sides === 4 ? Math.sin(a) * corner : bend(Math.sin(a))) * plan.depth * 0.5 * scale
    return new THREE.Vector3(plan.x + px * c - pz * k, y, plan.z + px * k + pz * c)
  })
}

/** What stands on the roof: plant rooms, masts and a line of light round the edge. */
function crown(props: Modeler, plan: TowerPlan, y: number, scale: number, rng: Rng): void {
  const turn = new THREE.Matrix4().makeRotationY(-plan.turn).setPosition(plan.x, y, plan.z)
  props.at(turn, () => {
    const w = plan.width * scale
    const d = plan.depth * scale
    props.paint(DARK_STEEL, 0.7, 0.2).move(0, 0.15, 0, () => props.box(w * 1.01, 0.5, d * 1.01))
    props.paint(CONCRETE, 0.85, 0).move(0, 1.6, 0, () => props.box(w * 0.62, 3, d * 0.56))
    if (rng.chance(0.5)) {
      const height = rng.range(9, 26)
      props.paint(STEEL, 0.4, 0.8).rod([w * 0.16, 2, 0], [w * 0.16, height, 0], [0.32, 0.06], 6)
      props.paint(RED, 0.4, 0, 7).move(w * 0.16, height, 0, () => props.ball(0.42, 6, 8))
    }
    if (rng.chance(0.42)) {
      // Light line around the roof edge.
      props.paint(rng.chance(0.6) ? WARM_LAMP : COOL_LAMP, 0.4, 0, 1.5)
      props.move(0, 0.5, d * 0.507, () => props.box(w * 1.02, 0.28, 0.12))
      props.move(0, 0.5, -d * 0.507, () => props.box(w * 1.02, 0.28, 0.12))
      props.move(w * 0.507, 0.5, 0, () => props.box(0.12, 0.28, d * 1.02))
      props.move(-w * 0.507, 0.5, 0, () => props.box(0.12, 0.28, d * 1.02))
    }
  })
}

function raise(walls: WallBuilder, props: Modeler, plan: TowerPlan, rng: Rng): void {
  const facade: Facade = [plan.style, plan.seed, plan.tint]
  const height = plan.top - BASE
  const kind = rng.next()
  if (kind < 0.42) {
    // Stepped slab.
    const tiers = 1 + Math.floor(rng.next() * 3)
    let from = BASE
    for (let tier = 0; tier < tiers; tier += 1) {
      const scale = 1 - tier * 0.19
      const to = tier === tiers - 1 ? plan.top : BASE + height * (0.62 + tier * 0.17)
      walls.storey(outline(plan, 4, 2, scale, 0, from), outline(plan, 4, 2, scale, 0, to), facade, false)
      if (tier < tiers - 1) {
        props.at(new THREE.Matrix4().makeRotationY(-plan.turn).setPosition(plan.x, to, plan.z), () =>
          props.paint(CONCRETE, 0.85, 0).box(plan.width * scale * 1.02, 0.7, plan.depth * scale * 1.02))
      }
      from = to
    }
    crown(props, plan, plan.top, 1 - (tiers - 1) * 0.19, rng)
    return
  }
  // Rounded tower, sometimes twisting or tapering as it climbs.
  const twist = kind < 0.68 ? rng.range(-1.2, 1.2) : 0
  const taper = kind < 0.68 ? 0.12 : rng.range(0.1, 0.42)
  const square = rng.range(2.2, 5)
  const levels = 9
  const scaleAt = (t: number) => 1 - taper * t * t
  for (let i = 0; i < levels; i += 1) {
    const a = i / levels
    const b = (i + 1) / levels
    walls.storey(
      outline(plan, 24, square, scaleAt(a), twist * a, BASE + height * a),
      outline(plan, 24, square, scaleAt(b), twist * b, BASE + height * b),
      facade, true,
    )
  }
  crown(props, { ...plan, turn: plan.turn + twist, width: plan.width * 0.86, depth: plan.depth * 0.86 }, plan.top, scaleAt(1), rng)
}

/** Towers of glass. */
const GLASS: Architect = { walls: 'facade', paint: 'structure', raise }

const SECTOR = 520

/** The hall stands alone, with this much open sky before and after it. */
const HALL_CLEARING = 130

export function buildCity(site: Site, { seed, architect = GLASS, reserved = [], districts, setback, depth: reach, far }: CityPlan): void {
  const { track, surfaces, quality: { cityDensity: density } } = site
  const rng = new Rng(seed)
  const roadPoints = sampleRoad(track)
  const plots: Plot[] = reserved.map(({ s, x, radius }) => {
    const spot = roadPoint(s, x, 0)
    return { x: spot.x, z: spot.z, radius }
  })
  const sectors = new Map<string, { walls: WallBuilder; props: Modeler }>()

  const clearOfRoad = (x: number, z: number, room: number) =>
    roadPoints.every((point) => Math.hypot(point.x - x, point.z - z) > room)
  const clearOfTowers = (x: number, z: number, room: number) =>
    plots.every((plot) => Math.hypot(plot.x - x, plot.z - z) > plot.radius + room)

  const build = (x: number, z: number, roadY: number, near: boolean, tall: number) => {
    const width = rng.range(16, near ? 30 : 46)
    const depth = rng.range(16, near ? 30 : 46)
    const radius = Math.hypot(width, depth) / 2
    if (!clearOfRoad(x, z, radius + 15) || !clearOfTowers(x, z, radius + 5)) return
    plots.push({ x, z, radius })
    const plan: TowerPlan = {
      x, z, radius, width, depth, turn: rng.next() * TAU,
      top: Math.max(roadY + tall, CLOUD_TOP + 16),
      style: Math.floor(rng.next() * 4), seed: rng.next(), tint: rng.next(),
    }
    const key = `${Math.floor(x / SECTOR)}:${Math.floor(z / SECTOR)}`
    let sector = sectors.get(key)
    if (!sector) {
      sector = { walls: new WallBuilder(), props: new Modeler(0.7) }
      sectors.set(key, sector)
    }
    architect.raise(sector.walls, sector.props, plan, rng, site)
  }

  const frame = createFrame()
  for (let s = track.start; s < track.end; s += 30 / density) {
    if (site.indoors(s, HALL_CLEARING)) continue
    const { position, right } = track.frameAt(s, frame)
    const { chance, low, high } = districts.find(({ until }) => s < until) ?? districts[districts.length - 1]
    for (const side of [-1, 1]) {
      if (!rng.chance(chance)) continue
      const distance = setback + Math.pow(rng.next(), 1.7) * reach
      build(position.x + right.x * side * distance, position.z + right.z * side * distance, position.y, distance < 90,
        rng.range(low, high))
    }
  }
  for (let i = 0; i < far.count * density; i += 1) {
    const { position } = track.frameAt(rng.range(0, track.end), frame)
    const angle = rng.next() * TAU
    const distance = rng.range(380, 1300)
    build(position.x + Math.cos(angle) * distance, position.z + Math.sin(angle) * distance, 0, false, rng.range(far.low, far.high))
  }
  for (const { walls, props } of sectors.values()) {
    site.add(walls.build(), surfaces[architect.walls])
    site.add(props.build(), surfaces[architect.paint])
  }
}

function sampleRoad(track: Track): Array<{ x: number; z: number }> {
  const points: Array<{ x: number; z: number }> = []
  const frame = createFrame()
  for (let s = track.start; s < track.end; s += 14) {
    const { position } = track.frameAt(s, frame)
    points.push({ x: position.x, z: position.z })
  }
  return points
}
