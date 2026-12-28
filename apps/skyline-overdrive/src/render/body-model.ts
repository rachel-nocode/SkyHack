import * as THREE from 'three'
import { clamp01, lerp, smoothstep, TAU } from '../sim/math'
import { Modeler, type Skin } from './modeling'
import { BONE, REST_JOINTS, type JointId } from './skeleton'

/** The rider's body in race leathers, built standing up around the rest pose. */

export const HELMET = 0
export const TRIM = 1
export const SUIT = 2
export const DARK = 3
export const ARMOUR = 4
export const VISOR = 5
export const GLOW = 6
export const SKIN = 7

export type Crest = 'none' | 'antennae' | 'spikes' | 'tail' | 'block' | 'fins' | 'horns'

export interface BodyShape {
  crest: Crest
  /** 1 is average. The heavyweight is wider everywhere. */
  bulk: number
}

export function suitColors(helmet: string, trim: string, suit: string): string[] {
  return [helmet, trim, suit, '#15171b', '#7b838c', '#07090d', trim, '#c98f6b']
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Stands a loft upright: its Z becomes height, its Y becomes forward. */
const UPRIGHT = new THREE.Matrix4().makeRotationX(-Math.PI / 2)

function torso(m: Modeler, bulk: number): void {
  const skin: Skin = ({ y }) => {
    if (y < 1.24) return [BONE.pelvis, BONE.chest, smoothstep(1.0, 1.22, y)]
    return [BONE.chest, BONE.head, smoothstep(1.475, 1.55, y) * 0.7]
  }
  const rows: Array<[height: number, forward: number, halfWidth: number, halfDepth: number]> = [
    [0.845, 0, 0.075, 0.07], [0.88, 0, 0.135, 0.1], [0.94, -0.008, 0.166, 0.122], [1.0, -0.006, 0.162, 0.116],
    [1.07, 0, 0.145, 0.103], [1.13, 0.002, 0.142, 0.1], [1.2, 0.004, 0.153, 0.108], [1.28, 0.006, 0.172, 0.12],
    [1.35, 0.002, 0.187, 0.122], [1.41, -0.004, 0.185, 0.11], [1.45, -0.008, 0.145, 0.092], [1.485, -0.008, 0.088, 0.075], [1.53, -0.004, 0.066, 0.066],
  ]
  m.bind(skin).at(UPRIGHT, () => {
    m.paint(SUIT, 0.48, 0.02)
    m.loft(rows.map(([z, y, w, d]) => ({ z, y, halfWidth: w * bulk, halfHeight: d * lerp(1, bulk, 0.6), square: 2.5 })), 26)
    m.paint(DARK, 0.6, 0.1)
    m.loft([[1.035, 0.156, 0.112], [1.075, 0.149, 0.108]].map(([z, w, d]) => ({ z, y: 0, halfWidth: w * bulk, halfHeight: d * lerp(1, bulk, 0.6), square: 2.5 })), 26, false)
    m.paint(TRIM, 0.45, 0.05)
    m.loft([[1.5, 0.074], [1.545, 0.071]].map(([z, r]) => ({ z, y: -0.004, halfWidth: r, halfHeight: r })), 18, false)
  })
  // The aero hump every racing suit has behind the neck.
  m.bind(BONE.chest).at(UPRIGHT, () => {
    m.paint(HELMET, 0.3, 0.15)
    m.loft([
      { z: 1.37, y: -0.1, halfWidth: 0.02, halfHeight: 0.012 }, { z: 1.41, y: -0.112, halfWidth: 0.05, halfHeight: 0.036, square: 2.6 },
      { z: 1.465, y: -0.112, halfWidth: 0.062, halfHeight: 0.05, square: 2.6 }, { z: 1.52, y: -0.1, halfWidth: 0.048, halfHeight: 0.04, square: 2.6 },
      { z: 1.555, y: -0.086, halfWidth: 0.024, halfHeight: 0.016 },
    ], 16)
    m.paint(TRIM, 0.3, 0.1).move(0, 0, 1.462, () => m.loft([
      { z: -0.05, y: -0.158, halfWidth: 0.012, halfHeight: 0.005 }, { z: 0, y: -0.164, halfWidth: 0.016, halfHeight: 0.006 }, { z: 0.06, y: -0.142, halfWidth: 0.012, halfHeight: 0.005 },
    ], 8))
  })
}

interface LimbShape {
  from: JointId
  bend: JointId
  to: JointId
  bones: readonly [above: number, upper: number, lower: number]
  /** Thickness from top to bottom. */
  radii: number[]
  /** Metres around the joint that share both bones. */
  blend: number
}

/** One smooth sleeve or trouser leg, tied to the bones above and below its joint. */
function limb(m: Modeler, { from, bend, to, bones, radii, blend }: LimbShape, slot: number): void {
  const [above, upper, lower] = bones
  const root = REST_JOINTS[from]
  const joint = REST_JOINTS[bend]
  const end = REST_JOINTS[to]
  const upperLength = root.distanceTo(joint)
  const total = upperLength + joint.distanceTo(end)
  const axis = end.clone().sub(root).normalize()
  m.bind((point) => {
    const along = point.clone().sub(root).dot(axis)
    if (along < blend) return [above, upper, clamp01(0.5 + along / (blend * 2))]
    return [upper, lower, smoothstep(upperLength - blend, upperLength + blend, along)]
  })
  const rings = (radii.length - 1) * (m.detail < 0.6 ? 2 : 3)
  const curve = new THREE.CatmullRomCurve3(radii.map((r, i) => v(i, r, 0)))
  const path = Array.from({ length: rings + 1 }, (_, i) => root.clone().addScaledVector(axis, (i / rings) * total))
  m.paint(slot, 0.48, 0.02).tube(path, path.map((_, i) => curve.getPoint(i / rings).y), 16, true)
}

function arm(m: Modeler, side: 1 | -1, bulk: number): void {
  const [shoulder, elbow, wrist, hand] = (side === 1
    ? ['shoulderR', 'elbowR', 'wristR', 'handR'] : ['shoulderL', 'elbowL', 'wristL', 'handL']) as JointId[]
  const upper = side === 1 ? BONE.upperArmR : BONE.upperArmL
  const fore = side === 1 ? BONE.foreArmR : BONE.foreArmL
  const fist = side === 1 ? BONE.handR : BONE.handL
  const thick = (r: number) => r * lerp(1, bulk, 0.9)
  limb(m, {
    from: shoulder, bend: elbow, to: wrist, bones: [BONE.chest, upper, fore],
    radii: [0.066, 0.064, 0.056, 0.05, 0.05, 0.043, 0.035].map(thick), blend: 0.05,
  }, SUIT)

  const s = REST_JOINTS[shoulder]
  const e = REST_JOINTS[elbow]
  const w = REST_JOINTS[wrist]
  const h = REST_JOINTS[hand]
  const down = e.clone().sub(s).normalize()
  // Shoulder cup and elbow slider.
  m.bind(upper).paint(ARMOUR, 0.32, 0.55)
  const cup = s.clone().addScaledVector(down, 0.035).add(v(side * 0.012, 0.018, 0))
  m.place([cup.x, cup.y, cup.z], [0, 0, side * 0.6], () => m.ball([thick(0.076), thick(0.058), thick(0.08)], 9, 16))
  m.bind(fore).paint(TRIM, 0.4, 0.2)
  const point = e.clone().addScaledVector(down, 0.02).add(v(0, 0, 0.032))
  m.move(point.x, point.y, point.z, () => m.ball([thick(0.036), thick(0.05), thick(0.028)], 6, 10))

  // Glove: cuff, then a closed fist with the thumb across it.
  m.paint(DARK, 0.62, 0.05).tube([w.clone().addScaledVector(down, -0.075), w.clone().addScaledVector(down, -0.02), w], [0.05, 0.045, 0.036].map(thick), 14)
  m.bind(fist).paint(DARK, 0.62, 0.05)
  const palm = h.clone().addScaledVector(down, -0.012)
  const across = v(0, 0, 1)
  const out = v(0, 0, 0).crossVectors(down, across).multiplyScalar(side)
  m.tube([w, palm], [0.034, 0.04], 12)
  for (let i = 0; i < 4; i += 1) {
    const base = palm.clone().addScaledVector(across, -0.033 + i * 0.022)
    m.tube([
      base.clone().addScaledVector(out, 0.022), base.clone().addScaledVector(out, 0.03).addScaledVector(down, 0.03),
      base.clone().addScaledVector(out, 0.004).addScaledVector(down, 0.045), base.clone().addScaledVector(out, -0.022).addScaledVector(down, 0.034),
      base.clone().addScaledVector(out, -0.026).addScaledVector(down, 0.008),
    ], 0.0125, 7)
  }
  m.tube([
    palm.clone().addScaledVector(across, -0.04), palm.clone().addScaledVector(across, -0.044).addScaledVector(out, -0.028).addScaledVector(down, 0.015),
    palm.clone().addScaledVector(across, -0.015).addScaledVector(out, -0.04).addScaledVector(down, 0.024),
  ], 0.0135, 7)
  m.paint(ARMOUR, 0.3, 0.7).tube([
    palm.clone().addScaledVector(across, -0.036).addScaledVector(out, 0.038).addScaledVector(down, 0.022),
    palm.clone().addScaledVector(across, 0.036).addScaledVector(out, 0.038).addScaledVector(down, 0.022),
  ], 0.01, 7)
}

function leg(m: Modeler, side: 1 | -1, bulk: number): void {
  const [hip, knee, ankle, toe] = (side === 1 ? ['hipR', 'kneeR', 'ankleR', 'toeR'] : ['hipL', 'kneeL', 'ankleL', 'toeL']) as JointId[]
  const thigh = side === 1 ? BONE.thighR : BONE.thighL
  const shin = side === 1 ? BONE.shinR : BONE.shinL
  const foot = side === 1 ? BONE.footR : BONE.footL
  const thick = (r: number) => r * lerp(1, bulk, 0.8)
  limb(m, {
    from: hip, bend: knee, to: ankle, bones: [BONE.pelvis, thigh, shin],
    radii: [0.092, 0.091, 0.08, 0.063, 0.066, 0.058, 0.044].map(thick), blend: 0.07,
  }, SUIT)
  const k = REST_JOINTS[knee]
  const a = REST_JOINTS[ankle]
  const t = REST_JOINTS[toe]
  // Knee cup with a slider puck on the outside.
  m.bind(shin).paint(ARMOUR, 0.35, 0.5)
  m.move(k.x, k.y - 0.012, k.z - 0.03, () => m.ball([thick(0.056), 0.075, thick(0.044)], 8, 12))
  m.paint(TRIM, 0.5, 0.05).move(k.x + side * thick(0.052), k.y - 0.03, k.z - 0.008, () => m.ball([0.022, 0.052, 0.04], 6, 10))
  // Boot: shaft, shin plate, foot, sole.
  m.paint(DARK, 0.45, 0.1)
  m.tube([v(a.x, 0.33, 0.008), v(a.x, 0.24, 0.01), v(a.x, 0.13, 0.016), v(a.x, 0.07, 0.018)], [0.064, 0.063, 0.053, 0.05].map(thick), 16)
  m.paint(HELMET, 0.35, 0.15).place([a.x, 0.22, -0.045], [0.04, 0, 0], () => m.ball([0.034, 0.1, 0.022], 8, 10))
  m.bind(foot).paint(DARK, 0.5, 0.1)
  m.loft([
    { z: -0.21, y: 0.032, halfWidth: 0.026, halfHeight: 0.02, x: t.x }, { z: -0.175, y: 0.038, halfWidth: 0.044, halfHeight: 0.032, square: 2.8, x: t.x },
    { z: -0.09, y: 0.05, halfWidth: 0.048, halfHeight: 0.045, square: 2.8, x: a.x }, { z: 0.0, y: 0.062, halfWidth: 0.043, halfHeight: 0.056, square: 2.8, x: a.x },
    { z: 0.07, y: 0.052, halfWidth: 0.038, halfHeight: 0.046, square: 2.6, x: a.x }, { z: 0.09, y: 0.046, halfWidth: 0.024, halfHeight: 0.03, x: a.x },
  ], 14)
  m.paint(TRIM, 0.6, 0).move(a.x, 0.008, -0.055, () => m.box(0.082, 0.016, 0.27))
}

/** Points on the helmet, by compass angle around the head and height angle. */
function shell(angle: number, height: number, grow = 0): THREE.Vector3 {
  const flat = Math.cos(height)
  const front = Math.max(0, Math.cos(angle)) * flat
  const low = Math.max(0, -Math.sin(height))
  const back = Math.max(0, -Math.cos(angle)) * flat
  // Round skull, a chin bar that juts forward, and a drawn-out tail.
  const x = Math.sin(angle) * flat * (0.128 - low * 0.018 + grow)
  const y = Math.sin(height) * (Math.sin(height) > 0 ? 0.142 : 0.15) + grow * Math.sin(height)
  const z = -Math.cos(angle) * flat * (0.15 + grow) - front * low * 0.055 + back * (0.02 + Math.max(0, Math.sin(height)) * 0.03)
  return v(x, 1.665 + y, z - 0.012)
}

function helmet(m: Modeler, crest: Crest): void {
  m.bind(BONE.head)
  const rings = m.round(18)
  const sides = m.round(30)
  const sheet = (from: number, to: number, low: number, high: number, rows: number, columns: number, grow: number) =>
    Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: columns + 1 }, (_, j) => shell(lerp(to, from, j / columns), lerp(low, high, i / rows), grow)))
  m.paint(HELMET, 0.16, 0.15)
  m.grid(Array.from({ length: rings + 1 }, (_, i) =>
    Array.from({ length: sides }, (_, j) => shell(-(j / sides) * TAU, lerp(-1.05, Math.PI / 2, i / rings)))), { loop: true, capStart: true })
  // Visor, with a bright rim and a trim stripe over the crown.
  m.paint(DARK, 0.4, 0.2).grid(sheet(-1.42, 1.42, -0.36, 0.44, 6, 20, 0.0015))
  m.paint(VISOR, 0.04, 0.85).grid(sheet(-1.33, 1.33, -0.3, 0.38, 6, 20, 0.004))
  m.paint(TRIM, 0.2, 0.15)
  for (const side of [-1, 1]) {
    m.grid(sheet(side * 0.16 - 0.05, side * 0.16 + 0.05, 0.47, 1.35, 8, 2, 0.0025))
    m.grid(sheet(side * 0.16 + Math.PI - 0.05, side * 0.16 + Math.PI + 0.05, 0.0, 1.35, 10, 2, 0.0025))
  }
  m.grid(sheet(-0.5, 0.5, -0.86, -0.72, 2, 10, 0.003))
  // Chin vent and a small rear wing.
  m.paint(DARK, 0.6, 0.1).grid(sheet(-0.28, 0.28, -0.64, -0.5, 2, 8, 0.003))
  m.paint(HELMET, 0.2, 0.15).place([0, 1.735, 0.158], [0.32, 0, 0], () => m.loft([
    { z: -0.05, y: 0, halfWidth: 0.07, halfHeight: 0.012 }, { z: 0.02, y: 0.004, halfWidth: 0.076, halfHeight: 0.01 }, { z: 0.05, y: 0.012, halfWidth: 0.066, halfHeight: 0.003 },
  ], 12))
  CRESTS[crest](m)
}

/** What makes each rival easy to tell apart from behind. */
const CRESTS: Record<Crest, (m: Modeler) => void> = {
  none: () => {},
  antennae: (m) => {
    m.mirror(() => {
      const stem = [v(0.05, 1.79, -0.03), v(0.085, 1.88, -0.01), v(0.14, 1.95, 0.05), v(0.2, 1.97, 0.13)]
      m.paint(TRIM, 0.5, 0).tube(stem, [0.008, 0.007, 0.006, 0.004], 6)
      const curve = new THREE.CatmullRomCurve3(stem)
      for (let i = 1; i < 9; i += 1) {
        const at = curve.getPoint(i / 9)
        const long = 0.055 * Math.sin((i / 9) * Math.PI) + 0.012
        m.rod([at.x, at.y, at.z], [at.x + long * 0.5, at.y - long * 0.4, at.z + long], [0.0045, 0.001], 4)
        m.rod([at.x, at.y, at.z], [at.x - long * 0.5, at.y + long * 0.7, at.z + long * 0.4], [0.0045, 0.001], 4)
      }
    })
  },
  spikes: (m) => {
    m.paint(TRIM, 0.4, 0.1)
    for (let i = 0; i < 8; i += 1) {
      const height = lerp(0.62, 2.55, i / 7)
      const base = height < Math.PI / 2 ? shell(0, height) : shell(Math.PI, Math.PI - height)
      const out = base.clone().sub(v(0, 1.665, 0)).normalize()
      const tip = base.clone().addScaledVector(out, 0.11 - Math.abs(i - 3) * 0.008).add(v(0, 0, 0.045))
      m.tube([base.clone().addScaledVector(out, -0.01), tip], [0.026, 0.002], 7)
    }
  },
  tail: (m) => {
    m.paint(TRIM, 0.7, 0)
    m.tube([v(0, 1.74, 0.15), v(0, 1.75, 0.22), v(0, 1.71, 0.33), v(0, 1.62, 0.43), v(0, 1.53, 0.48)], [0.02, 0.036, 0.034, 0.024, 0.004], 9)
    m.paint(DARK, 0.5, 0).move(0, 1.75, 0.18, () => m.ball([0.026, 0.026, 0.014], 6, 10))
  },
  block: (m) => {
    // A welder's plate bolted over the face.
    m.paint(ARMOUR, 0.5, 0.75).loft([
      { z: -0.232, y: 1.63, halfWidth: 0.1, halfHeight: 0.12, square: 7 }, { z: -0.15, y: 1.64, halfWidth: 0.136, halfHeight: 0.142, square: 6 },
      { z: 0.0, y: 1.655, halfWidth: 0.142, halfHeight: 0.146, square: 5 },
    ], 24)
    m.paint(GLOW, 0.4, 0, 4).move(0, 1.68, -0.236, () => m.box(0.13, 0.02, 0.012))
    m.paint(DARK, 0.5, 0.4).mirror(() => {
      for (const y of [1.55, 1.74]) m.move(0.078, y, -0.236, () => m.ball(0.011, 5, 7))
    })
  },
  fins: (m) => {
    m.paint(TRIM, 0.3, 0.1)
    for (const x of [-0.055, 0, 0.055]) {
      m.move(x, 0, 0, () => m.plate([[-0.06, 1.795], [0.02, 1.885 - Math.abs(x) * 0.6], [0.2, 1.93 - Math.abs(x)], [0.13, 1.8], [0.16, 1.72], [0.08, 1.72]], 0.012))
    }
  },
  horns: (m) => {
    m.mirror(() => {
      m.paint(TRIM, 0.22, 0.4)
      m.tube([v(0.1, 1.745, -0.02), v(0.16, 1.79, -0.01), v(0.19, 1.87, 0.03), v(0.165, 1.96, 0.1), v(0.12, 2.01, 0.17)], [0.032, 0.029, 0.022, 0.013, 0.002], 10)
      m.paint(GLOW, 0.4, 0, 3).tube([v(0.127, 1.66, -0.1), v(0.135, 1.68, -0.02), v(0.128, 1.7, 0.06)], 0.005, 5)
    })
  },
}

export function buildBody({ crest, bulk }: BodyShape, detail: number): THREE.BufferGeometry {
  const m = new Modeler(detail)
  torso(m, bulk)
  for (const side of [1, -1] as const) {
    arm(m, side, bulk)
    leg(m, side, bulk)
  }
  helmet(m, crest)
  const geometry = m.build()
  // Bones move it far from here, so never let the renderer guess where it is.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  return geometry
}
