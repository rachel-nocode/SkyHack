import * as THREE from 'three'
import { lerp } from '../../sim/math'
import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import type { Modeler } from '../modeling'
import { roadMatrix, roadPoint } from '../ribbon'
import { NEON, type NeonHue } from './neon-tubes'
import { COOL_LAMP, RED, WHITE } from './paint'
import type { Site } from './site'

/** Bridges that hang from something that glows: from tall towers by their cables, or from two long bows of light. */

const EDGE = ROAD_HALF_WIDTH
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Puts up everything that carries one bridge. The road itself is already there. */
export type BridgeStyle = (site: Site, bridge: Span) => void

/** Metres from the end of a bridge to its nearest tower. */
const PYLON_GAP = 62

/** The two tall towers. */
function pylons(m: Modeler, { from, to }: Span): void {
  const reach = EDGE + 1.7
  for (const s of [from + PYLON_GAP, to - PYLON_GAP]) {
    m.at(roadMatrix(s, 0, 0, undefined, true), () => {
      m.mirror(() => {
        const leg = [v(reach + 1.2, -95, 0), v(reach + 0.8, -3, 0), v(reach + 0.4, 14, 0), v(4.4, 46, 0), v(1.7, 70, 0)]
        m.paint(WHITE, 0.6, 0).tube(leg, [2.1, 1.35, 1.2, 0.95, 0.75], 6)
        // A line of light up the inside of each leg.
        m.paint(COOL_LAMP, 0.4, 0, 2.4).tube([v(reach - 0.8, 1.5, 0.2), v(reach - 0.85, 14, 0.2), v(3.5, 45, 0.2)], 0.09, 5)
      })
      m.paint(WHITE, 0.6, 0)
      m.move(0, -4.4, 0, () => m.box(reach * 2 + 2, 2.6, 2.6))
      m.move(0, 15.5, 0, () => m.box(reach * 2 + 0.4, 1.7, 1.7))
      m.move(0, 44, 0, () => m.box(8.6, 1.5, 1.5))
      m.move(0, 72, 0, () => m.box(3.4, 5, 1.7))
      m.paint(RED, 0.4, 0, 8).move(0, 75.2, 0, () => m.ball(0.5, 6, 8))
    })
  }
}

/**
 * Fans of cable that flick past at speed. They are lit from inside, warm by day and cool by night,
 * because bare steel against a bright sky is nothing but black lines.
 */
function cables(m: Modeler, { from, to }: Span, step: number, lamp: number): void {
  for (const s of [from + PYLON_GAP, to - PYLON_GAP]) {
    for (const side of [-1, 1]) {
      for (const way of [-1, 1]) {
        for (let along = step; along <= PYLON_GAP; along += step) {
          const climb = along / PYLON_GAP
          const foot = roadPoint(s + way * along, side * (EDGE + 0.62), 0.5)
          const outward = roadPoint(s, side * (3.4 - climb * 1.9), 0).sub(roadPoint(s, 0, 0))
          const top = roadPoint(s, 0, 0).add(v(0, 38 + climb * 31, 0)).add(outward)
          m.paint(lamp, 0.5, 0, 1.7).tube([foot, top], 0.055, 5, false)
          m.paint(WHITE, 0.5, 0.1).tube([foot, foot.clone().lerp(top, 0.03)], 0.11, 6)
        }
      }
    }
  }
}

/** `lamp` is the paint that the cables glow with. */
export const cableBridge = (lamp: number): BridgeStyle => (site, bridge) => {
  site.piece((m) => pylons(m, bridge), { cast: true })
  site.piece((m) => cables(m, bridge, site.quality.cableStep, lamp), { receive: false })
}

/** Two steel bows, one on each side of the road, with a line of light racing along them. Nothing stands in the way of the sky. */
export const bowBridge = (hue: NeonHue): BridgeStyle => (site, { from, to }) => {
  const RISE = 25
  const STEPS = 30
  /** `t` runs from one end of the bow to the other, and `off` is how far to the side of its middle. */
  const bow = (side: number, t: number, off = 0, up = 0) => {
    const high = 4 * t * (1 - t)
    return roadPoint(lerp(from - 6, to + 6, t), side * (EDGE + 2.1 - high * 1.5 + off), lerp(-6, RISE, high) + up)
  }
  const along = (side: number, off?: number, up?: number) => Array.from({ length: STEPS + 1 }, (_, i) => bow(side, i / STEPS, off, up))
  site.piece((m) => {
    for (const side of [-1, 1]) {
      m.paint(WHITE, 0.5, 0.1).tube(along(side), 0.75, 6)
      for (const t of Array.from({ length: 13 }, (_, i) => 0.14 + i * 0.06)) {
        const top = bow(side, t)
        const foot = roadPoint(lerp(from - 6, to + 6, t), side * (EDGE + 0.62), 0.5)
        m.paint(COOL_LAMP, 0.5, 0, 1.3).tube([foot, top], 0.06, 5, false)
      }
    }
    m.paint(WHITE, 0.6, 0)
    for (const t of [0.38, 0.5, 0.62]) m.tube([bow(-1, t), bow(1, t)], 0.42, 6)
  }, { cast: true })
  for (const side of [-1, 1]) {
    site.tubes.bend(along(side, -0.85), NEON[hue], { radius: 0.14, chase: 1.2 })
    site.tubes.bend(along(side, 0, 0.9), NEON[hue], { radius: 0.12, power: 0.8 })
  }
}
