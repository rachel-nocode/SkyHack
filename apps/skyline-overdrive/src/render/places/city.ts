import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { Rng } from '../../sim/rng'
import { createFrame, type Track } from '../../sim/track'
import { CLOUD_TOP } from '../atmosphere'
import { Modeler } from '../modeling'
import { roadPoint } from '../ribbon'
import { WallBuilder } from './facade'
import type { Site } from './site'
import { raiseTower, type Plot, type TowerPlan } from './towers'

/** Where the towers stand, all along a road and out to the horizon. */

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
  paint: 'towers' | 'mill'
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

/** Towers of glass. */
const GLASS: Architect = { walls: 'facade', paint: 'towers', raise: raiseTower }

const SECTOR = 520

/** Riders get a good look at towers this close to the road, so those have balconies, gardens and more. */
const CLOSE = 105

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

  const awayFrom = (x: number, z: number) => (point: THREE.Vector3) => Math.hypot(point.x - x, point.z - z)
  const nearestRoad = (x: number, z: number) => {
    const away = awayFrom(x, z)
    return roadPoints.reduce((best, point) => (away(point) < away(best) ? point : best))
  }
  const clearOfTowers = (x: number, z: number, room: number) =>
    plots.every((plot) => Math.hypot(plot.x - x, plot.z - z) > plot.radius + room)

  const build = (x: number, z: number, roadY: number, near: boolean, tall: number) => {
    const width = rng.range(16, near ? 30 : 46)
    const depth = rng.range(16, near ? 30 : 46)
    const radius = Math.hypot(width, depth) / 2
    const road = nearestRoad(x, z)
    const away = awayFrom(x, z)(road)
    if (away <= radius + 15 || !clearOfTowers(x, z, radius + 5)) return
    plots.push({ x, z, radius })
    const plan: TowerPlan = {
      x, z, radius, width, depth, turn: rng.next() * TAU,
      top: Math.max(roadY + tall, CLOUD_TOP + 16),
      style: Math.floor(rng.next() * 4), seed: rng.next(), tint: rng.next(),
      seenFrom: away < CLOSE * density ? road : undefined,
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

function sampleRoad(track: Track): THREE.Vector3[] {
  const points: THREE.Vector3[] = []
  const frame = createFrame()
  for (let s = track.start; s < track.end; s += 14) points.push(new THREE.Vector3().copy(track.frameAt(s, frame).position))
  return points
}
