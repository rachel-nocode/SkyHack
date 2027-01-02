import * as THREE from 'three'
import { lerp } from '../../sim/math'
import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import type { Modeler } from '../modeling'
import { roadMatrix, roadPoint } from '../ribbon'
import type { BridgeStyle } from './bridges'
import { NEON } from './neon-tubes'
import { RED, WARM_LAMP, WHITE } from './paint'
import { FIRST_LAMP, LAMP_GAP } from './road-surfaces'
import type { Scenery } from './scenery'
import type { Site } from './site'

/** The last bridge: two white gates as high as a skyscraper, and a road that hangs between them on two long curves of light. */

const EDGE = ROAD_HALF_WIDTH
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export const CANDLE: Scenery['lights']['bridge'] = [1, 0.62, 0.3]

/** Where the middle of each leg stands, how high the legs are, and the share of the bridge on either side of them. */
const LEG = EDGE + 4.6
const TOP = 118
const OUTSIDE = 0.2
/** The legs get slimmer in steps: from this height up, they are twice this wide and twice this deep. */
const STEPS = [{ from: -95, wide: 3.1, deep: 4.2 }, { from: 22, wide: 2.7, deep: 3.6 }, { from: 54, wide: 2.3, deep: 3 }, { from: 86, wide: 1.9, deep: 2.5 }] as const
/** Beams between the legs: how high their feet are, how much higher the middle is, and where they end at the top. */
const BEAMS = [{ low: 11.5, rise: 6, high: 22 }, { low: 44, rise: 5.5, high: 54 }, { low: 77, rise: 4.8, high: 86 }, { low: 107, rise: 4.4, high: TOP }] as const

/** How low the big cables hang over the road, and how far apart the thin ones are. */
const LOWEST = 5.5
const HANGERS = 11.25

/** A beam with an arch cut out of its underside. The arch is drawn from -1 to 1. */
export function archedBeam(m: Modeler, { half, low, rise, high, deep }: { half: number; low: number; rise: number; high: number; deep: number }): void {
  const row = (z: number, height: (t: number) => number) => Array.from({ length: 17 }, (_, i) => v(lerp(-half, half, i / 16), height(i / 8 - 1), z))
  const arch = (z: number) => row(z, (t) => low + rise * Math.sqrt(1 - t * t * 0.96))
  const roof = (z: number) => row(z, () => high)
  m.grid([arch(deep), roof(deep)]).grid([roof(-deep), arch(-deep)]).grid([arch(-deep), arch(deep)]).grid([roof(deep), roof(-deep)])
}

/** The line that light follows under such a beam. */
export const archLine = (half: number, low: number, rise: number, z: number) =>
  Array.from({ length: 21 }, (_, i) => i / 10 - 1).map((t) => v(t * half, low + rise * Math.sqrt(1 - t * t * 0.96), z))

function leg(m: Modeler): void {
  STEPS.forEach(({ from, wide, deep }, i) => {
    const to = STEPS[i + 1]?.from ?? TOP
    const slice = (z: number, grow: number) => ({ z, y: 0, halfWidth: wide + grow, halfHeight: deep + grow, square: 7 })
    m.place([LEG, 0, 0], [-Math.PI / 2, 0, 0], () => m.loft([slice(from, 0), slice(to, 0)], 24).loft([slice(to - 1.4, 0.4), slice(to, 0.4)], 24))
    // Ribs, so that the light has something to catch on.
    for (const x of [-0.55, 0, 0.55]) m.move(LEG + x * wide, (from + to) / 2, 0, () => m.box(wide * 0.24, to - from - 3.4, deep * 2 + 0.5))
  })
}

function tower(site: Site, s: number): void {
  const matrix = roadMatrix(s, 0, 0, undefined, true)
  const inside = LEG - STEPS[0].wide + 0.4
  site.piece((m) => m.at(matrix, () => {
    m.paint(WHITE, 0.6, 0).mirror(() => leg(m))
    BEAMS.forEach(({ low, rise, high }, i) => archedBeam(m, { half: inside + 1, low, rise, high: high - 0.4, deep: STEPS[Math.min(i + 1, 3)].deep - 0.5 }))
    m.move(0, -5, 0, () => m.box(inside * 2, 4, 6))
    m.paint(WARM_LAMP, 0.4, 0, 5).mirror(() => m.move(LEG, TOP + 1.6, 0, () => m.box(1.8, 3.2, 1.8)))
    m.paint(WHITE, 0.6, 0).mirror(() => m.move(LEG, TOP + 3.6, 0, () => m.box(2.6, 0.8, 2.6)))
    m.paint(RED, 0.4, 0, 8).mirror(() => m.move(LEG, TOP + 5, 0, () => m.ball(0.7, 6, 8)))
  }), { cast: true })

  const place = (points: readonly THREE.Vector3[]) => points.map((point) => point.clone().applyMatrix4(matrix))
  for (const face of [-1, 1]) {
    BEAMS.forEach(({ low, rise }, i) => {
      const { deep } = STEPS[Math.min(i + 1, 3)]
      site.tubes.bend(place(archLine(inside, low, rise, face * (deep - 0.3))), CANDLE, { radius: 0.12, power: 1.3 })
    })
    for (const side of [-1, 1]) site.tubes.bend(place([v(side * (inside - 0.45), 1.4, face * 2), v(side * (inside - 0.45), BEAMS[0].low, face * 2)]), CANDLE, { radius: 0.1, power: 1.3 })
  }
  for (const side of [-1, 1]) site.halos.shine(v(side * LEG, TOP + 2, 0).applyMatrix4(matrix), 15, [1, 0.5, 0.22])
}

/** Half way between two lamps, as near as possible to `s`. */
const betweenLamps = (s: number) => FIRST_LAMP + (Math.round((s - FIRST_LAMP) / LAMP_GAP - 0.5) + 0.5) * LAMP_GAP

export const suspensionBridge: BridgeStyle = (site, { from, to }: Span) => {
  const towers = [betweenLamps(lerp(from, to, OUTSIDE)), betweenLamps(lerp(to, from, OUTSIDE))] as const
  const [first, last] = towers
  for (const s of towers) tower(site, s)

  /** Height of a big cable over the road. Between the towers it hangs freely, and outside them it runs down to the ground just as heavily. */
  const curve = (TOP - LOWEST) / ((last - first) / 2) ** 2
  const height = (s: number) => {
    if (s >= first && s <= last) return LOWEST + curve * (s - (first + last) / 2) ** 2
    const [top, foot] = s < first ? [first, from] : [last, to]
    const t = (s - top) / (foot - top)
    return lerp(TOP, 0.5, t) - curve * (foot - top) ** 2 * t * (1 - t)
  }
  /** It leans out towards the tops of the towers. */
  const cable = (side: number, s: number, up = 0) => {
    const h = height(s)
    return v(side * lerp(EDGE + 1.7, LEG, h / TOP), h + up, 0).applyMatrix4(roadMatrix(s, 0, 0, undefined, true))
  }
  const count = Math.round((to - from) / HANGERS)
  const stops = [...Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count)), first, last].sort((a, b) => a - b)

  site.piece((m) => {
    for (const side of [-1, 1]) {
      m.paint(WHITE, 0.5, 0.1, 0.25).tube(stops.map((s) => cable(side, s)), 0.46, 8)
      for (const s of stops) {
        if (height(s) < 4 || s === first || s === last) continue
        const [foot, top] = [roadPoint(s, side * (EDGE + 0.62), 0.5), cable(side, s)]
        m.paint(WARM_LAMP, 0.5, 0, 1.5).tube([foot, top], 0.05, 5, false)
        m.paint(WARM_LAMP, 0.4, 0, 7).move(top.x, top.y + 0.62, top.z, () => m.ball(0.2, 4, 6))
      }
      // The blocks of concrete that hold the ends down.
      m.paint(WHITE, 0.85, 0)
      for (const s of [from, to]) m.at(roadMatrix(s, side * (EDGE + 2.7), 0, undefined, true), () => m.move(0, -2.2, 0, () => m.box(2.6, 5, 9)).box(1.7, 2.6, 3))
    }
  }, { receive: false })

  for (const side of [-1, 1]) {
    for (const s of stops) if (height(s) > 4) site.halos.shine(cable(side, s, 0.62), 2.4, [1.3, 0.72, 0.34])
    // Heartbeats that race along the cables, all the way to the hospital.
    site.tubes.bend(stops.map((s) => cable(side, s, 0.55)), NEON.pink, { radius: 0.17, power: 1.2, chase: 2.4 })
  }
}
