import * as THREE from 'three'
import type { Side } from '../../sim/rider'
import { Rng } from '../../sim/rng'
import { roadMatrix } from '../ribbon'
import type { Architect, Reserved } from './city'
import { BASE } from './facade'
import { buildFoundry, FOUNDRY_LIGHT } from './foundry'
import { Mill } from './mill'
import { ladleCrane, millPiece, ovens, pipeBridge, pipeRun, vents } from './mill-road'
import { MILL } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import type { Site } from './site'
import { slagHill } from './slag'
import { areaGates } from './toll-gates'
import { outline } from './towers'
import { trussBridge } from './truss'

/** Sheds with burning windows, bins, tanks and chimneys, as far as the smoke lets you see. */
const MILL_TOWN: Architect = {
  walls: 'millWalls',
  paint: 'mill',
  raise: (walls, props, plan, rng, site) => {
    const mill = new Mill(site, props)
    const { x, z, turn, width, depth, top } = plan
    const kind = rng.next()
    props.at(new THREE.Matrix4().makeRotationY(-turn).setPosition(x, 0, z), () => {
      if (kind < 0.46) {
        const roof = Math.min(top, 24 + rng.range(-8, 8))
        walls.storey(outline(plan, 4, 2, 1, 0, BASE), outline(plan, 4, 2, 1, 0, roof), [0, plan.seed, plan.tint], false)
        mill.sawtooth(width, depth, roof)
        if (rng.chance(0.35)) props.move(width * 0.3, 0, depth * 0.3, () => mill.chimney(roof + rng.range(24, 60), 2.4, fuel(rng)))
      } else if (kind < 0.62) mill.silos(1 + Math.round(depth / 16), Math.min(top, 30))
      else if (kind < 0.72) mill.tank(Math.min(width, depth) * 0.4, Math.min(top, 20) * 0.5)
      else mill.chimney(top + 26, 3 + rng.next() * 1.6, fuel(rng), rng.chance(0.4) ? MILL.oxide : MILL.soot)
    })
  },
}

const fuel = (rng: Rng) => (rng.chance(0.4) ? 'fire' : 'smoke')

/** The big things, on the outside of the bends where riders see them straight ahead. */
interface Landmark extends Reserved {
  draw: (mill: Mill) => void
}

const LANDMARKS: readonly Landmark[] = [
  { s: 60, x: 64, radius: 14, draw: (mill) => mill.chimney(66, 4, 'fire') },
  { s: 118, x: 70, radius: 14, draw: (mill) => mill.chimney(88, 4.4, 'smoke') },
  { s: 176, x: 64, radius: 14, draw: (mill) => mill.chimney(74, 4, 'fire') },
  { s: 90, x: -46, radius: 26, draw: (mill) => mill.silos(3, 24, 5.6) },
  { s: 430, x: -80, radius: 66, draw: (mill) => mill.furnace() },
  { s: 540, x: -56, radius: 34, draw: (mill) => mill.stoves(4) },
  { s: 640, x: 52, radius: 20, draw: (mill) => mill.tank(11, 6) },
  { s: 700, x: 58, radius: 20, draw: (mill) => mill.tank(11, 6) },
  { s: 930, x: 116, radius: 42, draw: (mill) => mill.coolingTower(58, 22) },
  { s: 1030, x: 150, radius: 42, draw: (mill) => mill.coolingTower(64, 23) },
  { s: 1090, x: 84, radius: 42, draw: (mill) => mill.coolingTower(52, 20) },
  { s: 2560, x: -84, radius: 66, draw: (mill) => mill.furnace() },
  { s: 2680, x: -56, radius: 34, draw: (mill) => mill.stoves(3) },
  { s: 3060, x: 70, radius: 14, draw: (mill) => mill.chimney(92, 4.6, 'fire') },
  { s: 3120, x: 78, radius: 14, draw: (mill) => mill.chimney(78, 4.4, 'smoke', MILL.oxide) },
  { s: 3180, x: 72, radius: 14, draw: (mill) => mill.chimney(86, 4.4, 'fire') },
  { s: 3620, x: -110, radius: 42, draw: (mill) => mill.coolingTower(60, 22) },
  { s: 3760, x: 120, radius: 42, draw: (mill) => mill.coolingTower(56, 22) },
  { s: 4060, x: -86, radius: 66, draw: (mill) => mill.furnace() },
]

const SLAG_HILL = { from: 1430, to: 1600, side: 1 } as const

type Run = readonly [from: number, to: number, side: Side]
/** The ovens burn right beside the road, so nothing may stand in front of them. */
const OVENS: readonly Run[] = [[330, 486, 1], [2960, 3216, -1]]
const PIPES: readonly Run[] = [
  [-190, 1150, -1], [-190, 316, 1], [500, 1150, 1], [1620, 1880, 1], [2270, 2946, -1], [3230, 4100, -1], [2270, 4100, 1],
]

function furnish(site: Site): void {
  for (const { s, x, draw } of LANDMARKS) {
    millPiece(site, (mill, m) => m.at(roadMatrix(s, x, 0, undefined, true), () => draw(mill)))
  }
  for (const [from, to, side] of PIPES) pipeRun(site, from, to, side)
  for (const [from, to, side] of OVENS) ovens(site, from, to, side)
  for (const s of [-70, 300, 620, 1120, 1520, 2330, 2760, 3000, 3400, 3820]) pipeBridge(site, s)
  for (const [s, aside] of [[180, 3], [880, -4], [1730, 0], [2500, 4], [3240, -3], [3620, 2]]) ladleCrane(site, s, aside)
  vents(site, [
    [-140, -1], [-140, 1], [-20, -1], [-20, 1], [240, 1], [380, -1], [660, -1], [660, 1], [780, -1], [960, 1], [1160, -1], [1160, 1], [1450, -1], [1640, -1], [1640, 1],
    [1800, -1], [1800, 1], [1840, -1], [1840, 1], [1880, -1], [1880, 1], [2270, -1], [2270, 1], [2440, 1], [2640, 1], [2780, -1], [2780, 1], [3340, -1], [3340, 1], [3520, 1],
    [3700, -1], [3840, -1], [3840, 1], [3880, -1], [3880, 1],
  ])
  slagHill(site, SLAG_HILL.from, SLAG_HILL.to, SLAG_HILL.side, new Rng(1480))
  buildFoundry(site)
  areaGates(site, 'tollThunderhead', 'tollNeon')
  gantry(site, 95, [{ id: 'rustworks', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
  gantry(site, 1600, [{ id: 'hotMetal', x: 0, width: 9.5 }], 1)
  gantry(site, 3560, [{ id: 'neon', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7)
  billboards(site, [[740, -1, 'boardTool'], [2820, 1, 'boardTow']])
}

/** Area 3: the steel mill. Chimneys, pipes and fire, and a foundry the road runs straight through. */
export const rustworks: Scenery = {
  moods: [{ s: 0, mood: 'forge' }],
  next: 'neon',
  lights: {
    street: [0.62, 0.95, 1.1],
    bridge: [0.62, 0.95, 1.1],
    strips: { day: [1, 0.2, 0.05], storm: [1, 0.24, 0.06], dark: [1, 0.24, 0.06], late: [1, 0.24, 0.06], turn: [0, 1] },
  },
  hall: FOUNDRY_LIGHT,
  bridges: [trussBridge],
  city: {
    seed: 1887,
    architect: MILL_TOWN,
    reserved: [...LANDMARKS, { s: (SLAG_HILL.from + SLAG_HILL.to) / 2, x: SLAG_HILL.side * 56, radius: 96 }],
    districts: [{ until: Infinity, chance: 0.5, low: 0, high: 60 }],
    setback: 44,
    depth: 260,
    far: { count: 130, low: 0, high: 80 },
  },
  airships: [],
  furnish,
}
