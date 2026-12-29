import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { createFrame, PAD_HALF_WIDTH, PAD_LENGTH, ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import { eachChunk, onScreen, roadPoint, sweep, type SweepPart } from '../ribbon'
import { CONCRETE, DARK_STEEL, WHITE } from './paint'
import type { Site } from './site'

const EDGE = ROAD_HALF_WIDTH

/** Something flat laid on the road, following its bends. `rise` lifts it off the ground along its length. */
function patchOnRoad(from: number, length: number, x: number, halfWidth: number, rise: (t: number) => number): THREE.BufferGeometry {
  const rows = 8
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let i = 0; i <= rows; i += 1) {
    const t = i / rows
    for (const side of [-1, 1]) {
      const point = roadPoint(from + length * t, x + side * halfWidth, rise(t))
      positions.push(point.x, point.y, point.z)
      uvs.push(side * 0.5 + 0.5, t)
    }
    if (i < rows) {
      const a = i * 2
      index.push(a, a + 1, a + 3, a, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  return geometry
}

const FRAME = createFrame()
const DECK: SweepPart[] = [{ outline: [[-EDGE, 0], [EDGE, 0]] }]

/**
 * The surface of the road. Every corner knows which way is across. Kilometres from the middle of the map, numbers are
 * too coarse to work that out from one pixel to the next, and mirrored lamps would break up into a weave.
 */
function deckGeometry(from: number, to: number): THREE.BufferGeometry {
  const geometry = sweep(DECK, from, to, 4)
  const uv = geometry.getAttribute('uv')
  const across = Array.from({ length: uv.count }, (_, i) => {
    const { x, y, z } = onScreen.track.frameAt(uv.getY(i), FRAME).right
    return [x, y, z]
  })
  return geometry.setAttribute('across', new THREE.Float32BufferAttribute(across.flat(), 3))
}

const GIRDER = [CONCRETE, 0.86, 0, 0] as const
const BEAM = [DARK_STEEL, 0.42, 0.8, 0] as const
const RAIL_PAINT = [WHITE, 0.45, 0.1, 0] as const

/** Where the handrail runs: distance from the middle of the road, and the heights of its two bars. */
export const RAIL = { x: EDGE + 0.38, top: 1.06, middle: 0.84 } as const

const pipe = (x: number, h: number, radius: number): SweepPart => ({
  surface: RAIL_PAINT,
  outline: Array.from({ length: 7 }, (_, i): [number, number] => [x - Math.cos(i * (TAU / 6)) * radius, h + Math.sin(i * (TAU / 6)) * radius]),
})

/** Handrails on both barriers. Too thin to throw a shadow worth having. */
const RAILS: SweepPart[] = [-1, 1].flatMap((side) => [pipe(side * RAIL.x, RAIL.top, 0.055), pipe(side * RAIL.x, RAIL.middle, 0.032)])

/** Barriers and the box girder that holds the road up. */
const SHELL: SweepPart[] = [
  { surface: GIRDER, outline: [[EDGE, 0], [EDGE + 0.16, 0.22], [EDGE + 0.24, 0.62], [EDGE + 0.52, 0.62], [EDGE + 0.6, -0.1]] },
  { surface: GIRDER, outline: [[-EDGE - 0.6, -0.1], [-EDGE - 0.52, 0.62], [-EDGE - 0.24, 0.62], [-EDGE - 0.16, 0.22], [-EDGE, 0]] },
  {
    surface: GIRDER,
    outline: [
      [EDGE + 0.6, -0.1], [EDGE + 0.6, -0.5], [EDGE - 1.6, -0.95], [EDGE - 3, -2.6], [-EDGE + 3, -2.6], [-EDGE + 1.6, -0.95],
      [-EDGE - 0.6, -0.5], [-EDGE - 0.6, -0.1],
    ],
  },
  { surface: BEAM, outline: [[EDGE - 3.2, -2.62], [EDGE - 3.6, -2.95], [EDGE - 4.2, -2.62]] },
  { surface: BEAM, outline: [[-EDGE + 4.2, -2.62], [-EDGE + 3.6, -2.95], [-EDGE + 3.2, -2.62]] },
]

const STRIP: SweepPart[] = [
  { outline: [[EDGE + 0.225, 0.5], [EDGE + 0.235, 0.6]] },
  { outline: [[-EDGE - 0.235, 0.6], [-EDGE - 0.225, 0.5]] },
]

/** Splits a stretch of road, so nothing is built across a broken bridge. */
function around(gaps: readonly Span[], from: number, to: number): Array<[from: number, to: number]> {
  const pieces: Array<[number, number]> = []
  let start = from
  for (const gap of gaps) {
    if (to <= gap.from || start >= gap.to) continue
    if (start < gap.from) pieces.push([start, gap.from])
    start = gap.to
  }
  if (start < to) pieces.push([start, to])
  return pieces
}

/** Tarmac, barriers and handrails, with the pads and arrows that lie on them. */
export function buildRoad(site: Site): void {
  const { track: { course }, surfaces: { structure, deck, strip, padArrows, rampArrows } } = site
  eachChunk(100, (from, to) => {
    for (const [a, b] of around(course.gaps, from, to)) {
      site.add(deckGeometry(a, b), deck, { receive: true })
      site.add(sweep(SHELL, a, b, 5), structure, { cast: true, receive: true })
      site.add(sweep(STRIP, a, b, 5), strip)
    }
  })
  eachChunk(300, (from, to) => {
    for (const [a, b] of around(course.gaps, from, to)) site.add(sweep(RAILS, a, b, 5), structure, { receive: true })
  })
  const lay = (patch: THREE.BufferGeometry, material: THREE.Material) => {
    site.add(patch, material).renderOrder = 6
  }
  for (const { s, x } of course.pads) lay(patchOnRoad(s, PAD_LENGTH, x, PAD_HALF_WIDTH, () => 0.03), padArrows)
  for (const { from, length, x, halfWidth, height } of course.ramps) {
    lay(patchOnRoad(from, length, x, Math.min(halfWidth, EDGE - 0.1), (t) => t * height + 0.05), rampArrows)
  }
}

/** Chequers right across the road. */
export function finishLine(site: Site, s: number): void {
  site.add(patchOnRoad(s - 2, 4, 0, EDGE, () => 0.02), site.surfaces.chequers).renderOrder = 6
}
