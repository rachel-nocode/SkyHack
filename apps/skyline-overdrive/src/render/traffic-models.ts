import * as THREE from 'three'
import { VEHICLE_SHAPES, type VehicleKind } from '../sim/traffic'
import { Modeler, type Slice } from './modeling'

/** Everyday vehicles, standing at the origin and facing -Z. Slot 0 is repainted for each copy. */

const PAINT = 0
const TRIM = 1
const GLASS = 2
const RUBBER = 3
const TAIL = 4
const HEAD = 5
const SILVER = 6
const AMBER = 7

export const TRAFFIC_COLORS = [
  '#ffffff', '#15181c', '#0b1016', '#0e0f11', '#ff2a18', '#fff1d8', '#aab1b8', '#ffa22e',
] as const

/** Paint for slot 0. Muted, so the racers always stand out. */
export const TRAFFIC_PAINT = [
  '#d9dcde', '#8d959c', '#3a4048', '#7a2a26', '#27406b', '#2d5c59', '#a98743', '#5c6b58', '#b9b2a4', '#4a3f57',
] as const

type Section = [z: number, bottom: number, top: number, halfWidth: number]

const hull = (sections: Section[], square = 5, taper = 0.05): Slice[] =>
  sections.map(([z, bottom, top, halfWidth]) => ({
    z, y: (bottom + top) / 2, halfHeight: (top - bottom) / 2, halfWidth, square, taper,
  }))

function wheels(m: Modeler, axles: number[], radius: number, outside: number, width: number): void {
  for (const z of axles) {
    m.mirror(() => m.move(outside - width / 2, radius, z, () => {
      const w = width / 2
      m.paint(RUBBER, 0.85, 0).spin([
        [0.001, -w], [radius - 0.03, -w], [radius, -w + 0.04], [radius, w - 0.04], [radius - 0.03, w], [radius * 0.66, w],
      ], 24)
      m.paint(SILVER, 0.35, 0.8).spin([[radius * 0.66, w - 0.01], [radius * 0.58, w - 0.04], [radius * 0.2, w - 0.015], [0.001, w - 0.01]], 24)
      // The dark arch around the tyre.
      m.paint(TRIM, 0.9, 0).spin([[radius + 0.015, w - 0.03], [radius + 0.07, w - 0.03], [radius + 0.07, w - 0.012], [radius + 0.015, w - 0.012]], 24)
    }))
  }
}

/** A pane standing slightly proud of the surface behind it. */
function pane(m: Modeler, at: [number, number, number], size: [number, number, number], tilt = 0): void {
  m.place(at, [tilt, 0, 0], () => m.box(...size))
}

function coupe(m: Modeler): void {
  m.paint(PAINT, 0.28, 0.35).loft(hull([
    [-2.25, 0.34, 0.6, 0.62], [-2.14, 0.27, 0.67, 0.82], [-1.7, 0.23, 0.74, 0.915], [-1, 0.22, 0.79, 0.94], [0, 0.22, 0.81, 0.94],
    [1, 0.22, 0.85, 0.94], [1.75, 0.25, 0.87, 0.92], [2.13, 0.3, 0.85, 0.85], [2.25, 0.4, 0.78, 0.74],
  ], 4.6, 0.1), 28)
  m.paint(GLASS, 0.08, 0.6).loft(hull([
    [-1.05, 0.72, 0.78, 0.72], [-0.62, 0.72, 1.05, 0.79], [-0.2, 0.72, 1.23, 0.8], [0.35, 0.72, 1.285, 0.8], [0.95, 0.74, 1.23, 0.78],
    [1.45, 0.76, 1.06, 0.74], [1.86, 0.78, 0.88, 0.66],
  ], 4, 0.22), 28)
  m.paint(PAINT, 0.28, 0.35).loft(hull([
    [-0.3, 1.2, 1.235, 0.5], [-0.05, 1.24, 1.28, 0.57], [0.4, 1.265, 1.305, 0.585], [0.85, 1.235, 1.27, 0.56], [1.15, 1.17, 1.2, 0.5],
  ], 3), 18)
  m.paint(TRIM, 0.7, 0.1).loft(hull([[1.95, 0.2, 0.44, 0.8], [2.24, 0.24, 0.44, 0.74], [2.3, 0.28, 0.4, 0.66]], 5), 20)
  m.loft(hull([[-2.29, 0.27, 0.4, 0.6], [-2.2, 0.22, 0.42, 0.78], [-1.9, 0.2, 0.4, 0.86]], 5), 20)
  m.paint(TAIL, 0.4, 0, 5).move(0, 0.715, 2.235, () => m.box(1.42, 0.045, 0.05))
  m.mirror(() => m.move(0.62, 0.665, 2.232, () => m.box(0.2, 0.05, 0.05)))
  m.paint(HEAD, 0.3, 0, 5).mirror(() => m.place([0.6, 0.6, -2.18], [0, -0.3, 0], () => m.box(0.34, 0.05, 0.05)))
  m.paint(SILVER, 0.5, 0.2).move(0, 0.5, 2.27, () => m.box(0.44, 0.1, 0.02))
  wheels(m, [-1.36, 1.38], 0.34, 0.955, 0.25)
}

function van(m: Modeler): void {
  m.paint(PAINT, 0.4, 0.15).loft(hull([
    [-2.6, 0.36, 0.72, 0.84], [-2.47, 0.3, 0.98, 0.95], [-1.86, 0.27, 1.2, 1], [-1.15, 0.27, 2.02, 1], [-0.86, 0.27, 2.17, 1],
    [2.4, 0.3, 2.2, 1], [2.56, 0.34, 2.14, 0.965], [2.6, 0.4, 2.06, 0.92],
  ], 8, 0.05), 32)
  m.paint(GLASS, 0.08, 0.6)
  pane(m, [0, 1.645, -1.53], [1.66, 0.03, 0.92], -0.864)
  m.mirror(() => {
    pane(m, [0.985, 1.68, -0.62], [0.03, 0.48, 0.82])
    pane(m, [0.42, 1.7, 2.6], [0.62, 0.46, 0.03])
    m.paint(TRIM, 0.7, 0.1).move(1.005, 0.6, 0.55, () => m.box(0.02, 0.07, 3.2))
    m.paint(TAIL, 0.4, 0, 4.5).move(0.88, 1.12, 2.585, () => m.box(0.1, 0.52, 0.05))
    m.paint(HEAD, 0.3, 0, 5).move(0.72, 0.8, -2.52, () => m.box(0.3, 0.1, 0.06))
    m.paint(TRIM, 0.5, 0.2).place([1.12, 1.5, -1.05], [0, 0.2, 0], () => m.box(0.2, 0.24, 0.08))
    m.paint(GLASS, 0.08, 0.6)
  })
  m.paint(TRIM, 0.7, 0.1).move(0, 0.42, 2.6, () => m.box(1.9, 0.17, 0.12))
  m.move(0, 1.2, 2.612, () => m.box(0.025, 1.6, 0.02))
  m.paint(SILVER, 0.5, 0.2).move(0.4, 0.86, 2.62, () => m.box(0.44, 0.11, 0.02))
  wheels(m, [-1.65, 1.6], 0.36, 1.03, 0.26)
}

function truck(m: Modeler): void {
  // The trailer.
  m.paint(PAINT, 0.5, 0.1).move(0, 2.32, 1.5, () => m.box(2.46, 2.72, 9.36))
  m.paint(SILVER, 0.4, 0.7)
  m.mirror(() => {
    for (let i = 0; i <= 13; i += 1) m.move(1.235, 2.32, -3.14 + i * 0.714, () => m.box(0.03, 2.66, 0.055))
    m.move(1.215, 3.67, 1.5, () => m.box(0.09, 0.08, 9.4))
    m.move(1.215, 0.98, 1.5, () => m.box(0.09, 0.12, 9.4))
    // Rear doors with their lock bars.
    m.move(0.62, 2.32, 6.19, () => m.box(1.1, 2.5, 0.03))
    for (const x of [0.34, 0.86]) m.rod([x, 1.15, 6.235], [x, 3.5, 6.235], 0.024, 6)
  })
  m.paint(TRIM, 0.8, 0.2).move(0, 0.9, 1.4, () => m.box(1.1, 0.24, 8.9))
  m.move(0, 0.52, 6.12, () => m.box(2.3, 0.14, 0.1))
  m.mirror(() => {
    m.move(0.95, 0.72, 6.08, () => m.box(0.07, 0.4, 0.07))
    m.move(1.05, 0.62, 0.9, () => m.box(0.05, 0.5, 4.2))
    m.paint(TAIL, 0.4, 0, 4.5).move(0.98, 0.78, 6.16, () => m.box(0.4, 0.13, 0.05))
    m.paint(TAIL, 0.4, 0, 2.4).move(1.12, 3.56, 6.2, () => m.box(0.14, 0.05, 0.03))
    m.paint(AMBER, 0.4, 0, 2.6)
    for (const z of [-2.6, -0.4, 1.8, 4]) m.move(1.27, 1.1, z, () => m.box(0.03, 0.05, 0.13))
    m.paint(TRIM, 0.8, 0.2)
  })
  // Hazard board across the back.
  for (let i = -4; i <= 4; i += 1) {
    m.paint(i % 2 ? TAIL : AMBER, 0.6, 0, i % 2 ? 0.35 : 0.5)
    m.move(i * 0.255, 1.13, 6.21, () => m.box(0.245, 0.13, 0.02))
  }
  // The cab.
  m.paint(SILVER, 0.35, 0.3).loft(hull([
    [-6.2, 0.5, 1.5, 1.08], [-6.12, 0.44, 2.2, 1.18], [-5.95, 0.42, 3.02, 1.2], [-5.4, 0.42, 3.26, 1.2], [-4.1, 0.5, 3.42, 1.2], [-3.7, 0.6, 3.44, 1.16],
  ], 9, 0.03), 32)
  m.paint(GLASS, 0.08, 0.6)
  pane(m, [0, 2.45, -6.09], [2, 0.86, 0.04], 0.21)
  m.mirror(() => pane(m, [1.19, 2.38, -5.35], [0.03, 0.72, 0.94]))
  m.paint(HEAD, 0.3, 0, 5).mirror(() => m.move(0.86, 0.86, -6.16, () => m.box(0.34, 0.14, 0.06)))
  m.paint(AMBER, 0.4, 0, 3).mirror(() => m.move(0.62, 3.24, -5.72, () => m.box(0.16, 0.06, 0.06)))
  wheels(m, [-5.15, -3, 3.55, 4.75], 0.5, 1.245, 0.42)
}

function bus(m: Modeler): void {
  m.paint(PAINT, 0.34, 0.25).loft(hull([
    [-5.6, 0.5, 2.4, 1.08], [-5.5, 0.38, 2.95, 1.2], [-5.2, 0.32, 3.14, 1.25], [4.9, 0.32, 3.2, 1.25], [5.45, 0.36, 3.12, 1.2], [5.6, 0.44, 2.95, 1.1],
  ], 9, 0.03), 36)
  m.paint(GLASS, 0.07, 0.6)
  m.mirror(() => {
    m.move(1.235, 2.12, -0.25, () => m.box(0.035, 0.92, 9.9))
    m.paint(TRIM, 0.6, 0.2)
    for (let i = 0; i <= 7; i += 1) m.move(1.25, 2.12, -5 + i * 1.36, () => m.box(0.03, 0.96, 0.06))
    m.paint(HEAD, 0.3, 0, 5).move(0.86, 0.8, -5.56, () => m.box(0.36, 0.12, 0.06))
    m.paint(TAIL, 0.4, 0, 4.5).move(1.02, 1.32, 5.55, () => m.box(0.12, 0.6, 0.08))
    m.paint(AMBER, 0.4, 0, 2.4).move(1.02, 2.78, 5.55, () => m.box(0.12, 0.06, 0.06))
    m.paint(GLASS, 0.07, 0.6)
  })
  pane(m, [0, 1.98, -5.56], [2.1, 1.3, 0.06], 0.08)
  pane(m, [0, 2.2, 5.57], [1.84, 0.8, 0.05])
  // Route displays, front and back.
  m.paint(AMBER, 0.6, 0, 3.2)
  for (const x of [-0.5, -0.32, -0.02, 0.16, 0.34, 0.52]) m.move(x, 2.81, 5.575, () => m.box(0.1, 0.13, 0.03))
  m.move(0, 2.82, -5.53, () => m.box(1.2, 0.16, 0.04))
  m.paint(TRIM, 0.8, 0.2)
  for (let i = 0; i < 5; i += 1) m.move(0, 0.92 + i * 0.12, 5.6, () => m.box(1.35, 0.055, 0.03))
  m.move(0, 0.46, 5.58, () => m.box(2.2, 0.2, 0.1))
  m.move(0, 3.27, -1.6, () => m.box(1.5, 0.16, 2.4))
  m.move(0, 3.27, 2.9, () => m.box(1.5, 0.16, 1.7))
  wheels(m, [-3.6, 3.2], 0.48, 1.265, 0.34)
}

const BUILDERS: Record<VehicleKind, (m: Modeler) => void> = { coupe, van, truck, bus }

export function buildVehicle(kind: VehicleKind): THREE.BufferGeometry {
  const m = new Modeler()
  BUILDERS[kind](m)
  return m.build()
}

/** Where a vehicle's tail lights shine from: half the gap between them, their height, how far back. */
export const TAIL_LIGHTS: Record<VehicleKind, readonly [number, number, number]> = {
  coupe: [0.62, 0.7, VEHICLE_SHAPES.coupe.halfLength],
  van: [0.88, 1.12, VEHICLE_SHAPES.van.halfLength],
  truck: [0.98, 0.78, VEHICLE_SHAPES.truck.halfLength],
  bus: [1.02, 1.32, VEHICLE_SHAPES.bus.halfLength],
}
