import * as THREE from 'three'
import { TAU } from '../../sim/math'
import { air } from '../atmosphere'
import { Modeler, type Slice } from '../modeling'
import { roadMatrix } from '../ribbon'
import { RoadGlow } from '../road-glow'
import type { Site } from './site'

/** The people who have been up all night, out on the road with a trolley, waiting for what is in the box. */

export const CLINIC_COLORS = ['#f2efe8', '#3b959c', '#303c58', '#dfa381', '#96603f', '#5c3b2c', '#a5dbe6', '#29211e'] as const
const [WHITE, SCRUBS, NAVY, FAIR, BROWN, DEEP, PALE, DARK] = [0, 1, 2, 3, 4, 5, 6, 7]
/** A touch of light of their own, like the walls. It also keeps the stains of old concrete off their clothes. */
const CLEAN = 0.05

type Skin = typeof FAIR | typeof BROWN | typeof DEEP
type Spot = readonly [x: number, y: number, z: number]

interface Person {
  /** Where they stand: metres to the right, and metres in front of the doors. */
  at: readonly [x: number, z: number]
  /** Radians away from looking straight down the road. */
  turn: number
  tall: number
  skin: Skin
  coat?: boolean
  hair: 'short' | 'bun' | 'cap'
  arms: 'wave' | 'reach' | 'wait'
}

const SHIFT: readonly Person[] = [
  { at: [2.1, 21.6], turn: -0.3, tall: 1.72, skin: BROWN, coat: true, hair: 'bun', arms: 'reach' },
  { at: [4.1, 16.4], turn: -0.22, tall: 1.84, skin: FAIR, coat: true, hair: 'short', arms: 'wave' },
  { at: [-3.2, 17.3], turn: 0.24, tall: 1.68, skin: DEEP, hair: 'cap', arms: 'reach' },
  { at: [0.5, 14.6], turn: -0.04, tall: 1.78, skin: FAIR, hair: 'cap', arms: 'wait' },
]

const TROLLEY = [-1.9, 15.9] as const

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Everybody is modelled this tall, in metres, and looks along +Z. */
const TALL = 1.75
const SHOULDER: Spot = [0.185, 1.385, 0]
/** Elbow, wrist and fingertips of the right arm. */
const ARMS: Record<Person['arms'], readonly [Spot, Spot, Spot]> = {
  wait: [[0.246, 1.12, -0.03], [0.236, 0.89, 0.06], [0.23, 0.75, 0.09]],
  reach: [[0.262, 1.15, 0.1], [0.176, 1.13, 0.35], [0.14, 1.14, 0.5]],
  wave: [[0.42, 1.51, 0.05], [0.37, 1.77, 0.1], [0.35, 1.94, 0.12]],
}

const bent = (points: readonly Spot[], steps = 8) => new THREE.CatmullRomCurve3(points.map((at) => v(...at))).getPoints(steps)
const between = (list: readonly number[], t: number) => {
  const at = t * (list.length - 1)
  const i = Math.min(list.length - 2, Math.floor(at))
  return list[i] + (list[i + 1] - list[i]) * (at - i)
}
/** A limb that gets thinner along the way. */
const limb = (m: Modeler, points: readonly Spot[], thick: readonly number[], sides = 10) => {
  const path = bent(points)
  return m.tube(path, path.map((_, i) => between(thick, i / (path.length - 1))), sides)
}
/** Something round that stands up, in slices from the bottom to the top. */
const upright = (m: Modeler, slices: Slice[]) => m.place([0, 0, 0], [-Math.PI / 2, 0, 0], () => m.loft(slices, 16))
const slice = (height: number, halfWidth: number, halfHeight: number): Slice => ({ z: height, y: 0, halfWidth, halfHeight, square: 2.4 })

/** An open coat. Every row: how high, half its width and depth, and how far it opens at the front, in radians. */
const COAT = [
  [0.5, 0.235, 0.172, 0.42], [0.78, 0.208, 0.152, 0.24], [1.02, 0.18, 0.13, 0.06], [1.12, 0.182, 0.132, 0.1],
  [1.28, 0.202, 0.139, 0.34], [1.4, 0.196, 0.121, 0.62], [1.46, 0.118, 0.096, 0.8], [1.505, 0.082, 0.086, 0.86],
] as const

function coat(m: Modeler): void {
  const sides = 22
  const onCoat = ([y, wide, deep]: (typeof COAT)[number], angle: number, grow = 1) => v(Math.sin(angle) * wide * grow, y, Math.cos(angle) * deep * grow)
  const rows = COAT.map((row) => {
    const open = row[3]
    const around = Array.from({ length: sides + 1 }, (_, i) => onCoat(row, open + (i / sides) * (TAU - open * 2)))
    // The edges turn inwards, so the cloth looks as thick as cloth.
    return [onCoat(row, open, 0.9), ...around, onCoat(row, -open, 0.9)]
  })
  m.paint(WHITE, 0.8, 0, CLEAN).grid(rows)
  const lapel = (side: number) => COAT.slice(3).map((row) => onCoat(row, row[3] * side, 1.03))
  const collar = Array.from({ length: 7 }, (_, i) => onCoat(COAT[7], COAT[7][3] + ((i + 1) / 8) * (TAU - COAT[7][3] * 2), 1.06))
  m.tube(new THREE.CatmullRomCurve3([...lapel(1), ...collar, ...lapel(-1).reverse()]).getPoints(34), 0.0155, 6)
  m.paint(PALE, 0.5, 0, CLEAN).move(0.1, 1.24, 0.134, () => m.box(0.055, 0.075, 0.012))
}

/** From the wrist to the fingertips. */
function hand(m: Modeler, wrist: Spot, tips: Spot): void {
  const along = v(...tips).sub(v(...wrist))
  const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), along.clone().normalize()))
  m.at(turn.setPosition(...wrist), () => {
    const long = along.length()
    m.move(0, long * 0.34, 0, () => m.ball([0.037, long * 0.36, 0.017], 8, 10))
    for (const [x, reach] of [[-0.027, 0.86], [-0.009, 0.98], [0.009, 1], [0.027, 0.9]]) m.rod([x, long * 0.5, 0], [x * 1.25, long * reach, 0.004], [0.0092, 0.0068], 6)
    m.rod([-0.026, long * 0.2, 0], [-0.062, long * 0.56, 0.012], [0.0105, 0.0078], 6)
  })
}

function head(m: Modeler, { skin, hair }: Person): void {
  m.paint(skin, 0.62, 0, CLEAN).rod([0, 1.43, -0.008], [0, 1.6, 0.002], [0.054, 0.05], 12)
  m.move(0, 1.655, 0, () => m.ball([0.077, 0.106, 0.094], 14, 18))
  m.move(0, 1.588, 0.018, () => m.ball([0.057, 0.058, 0.07], 10, 14))
  m.mirror(() => m.move(0.077, 1.645, -0.004, () => m.ball([0.012, 0.028, 0.018], 6, 8)))
  m.paint(PALE, 0.7, 0, CLEAN).move(0, 1.603, 0.046, () => m.ball([0.061, 0.046, 0.058], 10, 14))
  m.mirror(() => {
    m.paint(WHITE, 0.4, 0, CLEAN).move(0.03, 1.662, 0.0855, () => m.ball([0.0135, 0.0085, 0.006], 8, 10))
    m.paint(DARK, 0.4, 0, CLEAN).move(0.0295, 1.662, 0.0905, () => m.ball([0.0066, 0.0072, 0.003], 6, 8))
    m.place([0.031, 1.684, 0.0885], [0, 0, -0.08], () => m.box(0.036, 0.0075, 0.008))
  })
  m.paint(hair === 'cap' ? SCRUBS : DARK, 0.75, 0, CLEAN).move(0, 1.694, -0.017, () => m.ball([0.084, 0.091, 0.1], 12, 18))
  if (hair !== 'cap') m.move(0, 1.64, -0.045, () => m.ball([0.08, 0.085, 0.066], 10, 14))
  if (hair === 'bun') m.move(0, 1.735, -0.118, () => m.ball(0.046, 8, 12))
}

function stethoscope(m: Modeler): void {
  m.paint(DARK, 0.35, 0, CLEAN)
  m.tube(bent([[-0.062, 1.19, 0.143], [-0.088, 1.36, 0.122], [-0.08, 1.49, 0.034], [0, 1.525, -0.078], [0.08, 1.49, 0.034], [0.088, 1.36, 0.122], [0.052, 1.12, 0.144]], 26), 0.0088, 6)
  m.paint(PALE, 0.2, 0.7).move(0.052, 1.11, 0.146, () => m.ball([0.021, 0.021, 0.011], 6, 10))
}

function body(m: Modeler, person: Person): void {
  const cloth = person.coat ? WHITE : SCRUBS
  const gloves = person.arms === 'reach' ? PALE : person.skin
  m.mirror(() => {
    m.paint(person.coat ? NAVY : SCRUBS, 0.85, 0, CLEAN)
    limb(m, [[0.094, 0.9, 0], [0.104, 0.5, 0.018], [0.112, 0.1, 0]], [0.096, 0.076, 0.066])
    m.paint(WHITE, 0.5, 0, CLEAN).move(0.113, 0.052, 0.04, () => m.loft([
      { z: -0.11, y: 0, halfWidth: 0.032, halfHeight: 0.036 }, { z: -0.04, y: 0.006, halfWidth: 0.045, halfHeight: 0.052 },
      { z: 0.07, y: -0.008, halfWidth: 0.05, halfHeight: 0.042 }, { z: 0.14, y: -0.022, halfWidth: 0.034, halfHeight: 0.026 },
    ], 12))
  })
  m.paint(SCRUBS, 0.85, 0, CLEAN)
  upright(m, [slice(0.78, 0.168, 0.118), slice(0.92, 0.172, 0.12), slice(1.06, 0.152, 0.106), slice(1.26, 0.178, 0.12), slice(1.38, 0.186, 0.106), slice(1.45, 0.112, 0.08), slice(1.49, 0.058, 0.058)])
  if (person.coat) coat(m)
  if (person.coat) stethoscope(m)
  m.mirror((side) => {
    // Only one arm waves. The other one hangs down.
    const waving = person.arms === 'wave' && side === 1
    const [elbow, wrist, tips] = ARMS[person.arms === 'wave' && !waving ? 'wait' : person.arms]
    m.paint(cloth, 0.8, 0, CLEAN).move(...SHOULDER, () => m.ball(0.069, 10, 12))
    if (waving) limb(m, [SHOULDER, elbow], [0.068, 0.053])
    else if (person.coat) limb(m, [SHOULDER, elbow, wrist], [0.068, 0.054, 0.045])
    else {
      m.paint(person.skin, 0.62, 0, CLEAN)
      limb(m, [SHOULDER, elbow, wrist], [0.05, 0.041, 0.029])
      m.paint(cloth, 0.8, 0, CLEAN)
      limb(m, [SHOULDER, [elbow[0], elbow[1], elbow[2]].map((value, i) => SHOULDER[i] + (value - SHOULDER[i]) * 0.7) as unknown as Spot], [0.068, 0.066])
    }
    if (!waving) hand(m.paint(gloves, 0.55, 0, CLEAN), wrist, tips)
  })
  head(m, person)
}

/** The half of the arm that swings from side to side. It turns round the elbow. */
function forearm(m: Modeler, { skin }: Person): void {
  const [elbow, wrist, tips] = ARMS.wave
  m.move(-elbow[0], -elbow[1], -elbow[2], () => {
    m.paint(WHITE, 0.8, 0, CLEAN).move(...elbow, () => m.ball(0.053, 8, 10))
    limb(m, [elbow, wrist], [0.053, 0.045])
    hand(m.paint(skin, 0.55, 0, CLEAN), wrist, tips)
  })
}

/** A stretcher on wheels with a clean sheet, and a drip on a stand. */
function trolley(m: Modeler): void {
  const [half, long, high] = [0.34, 0.98, 0.84]
  m.paint(PALE, 0.3, 0.7).mirror(() => {
    m.rod([half, high, -long], [half, high, long], 0.022, 8)
    m.rod([half, high + 0.26, -0.62], [half, high + 0.26, 0.4], 0.014, 8)
    for (const z of [-0.62, -0.11, 0.4]) m.rod([half, high, z], [half, high + 0.26, z], 0.012, 6)
    m.rod([half - 0.03, high, -0.72], [half - 0.03, 0.16, 0.72], 0.02, 8).rod([half - 0.03, high, 0.72], [half - 0.03, 0.16, -0.72], 0.02, 8)
  })
  m.rod([half + 0.06, 0.5, -0.86], [half + 0.06, 2.05, -0.86], 0.013, 8).rod([half - 0.08, 2.05, -0.86], [half + 0.2, 2.05, -0.86], 0.01, 6)
  m.paint(DARK, 0.6, 0, CLEAN).mirror(() => { for (const z of [-0.74, 0.74]) m.move(half - 0.03, 0.085, z, () => m.spin([[0.085, -0.018], [0.085, 0.018]], 14)) })
  const sheet = (height: number, x: number, z: number): Slice => ({ z: height, y: 0, halfWidth: x, halfHeight: z, square: 7 })
  m.paint(SCRUBS, 0.8, 0, CLEAN)
  upright(m, [sheet(high + 0.01, half - 0.02, long - 0.02), sheet(high + 0.1, half - 0.01, long - 0.01), sheet(high + 0.13, half - 0.05, long - 0.05)])
  m.paint(WHITE, 0.85, 0, CLEAN).move(0, high + 0.17, -0.7, () => m.ball([0.25, 0.065, 0.17], 8, 14))
  m.paint(PALE, 0.25, 0, 0.35).move(half + 0.17, 1.86, -0.86, () => m.ball([0.06, 0.13, 0.03], 8, 12))
}

const WAVE = { reach: 0.3, pace: 7.5 } as const
const AXIS = v(0, 0, 1)
const TURN = new THREE.Quaternion()

/** Puts everybody in front of the doors, which are `end` metres down the road. */
export function nightShift(site: Site, end: number): void {
  const { clinic } = site.surfaces
  const doors = roadMatrix(end, 0, 0.02, undefined, true)
  const spot = ({ at: [x, z], turn, tall }: Person) => doors.clone().multiply(new THREE.Matrix4().compose(v(x, 0, z), new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), turn), v(1, 1, 1).multiplyScalar(tall / TALL)))
  const shadows = { cast: true, receive: true }
  site.piece((m) => {
    for (const person of SHIFT) m.at(spot(person), () => body(m, person))
    m.at(doors, () => m.place([TROLLEY[0], 0, TROLLEY[1]], [0, 0.1, 0], () => trolley(m)))
  }, shadows, clinic)
  const shade = site.keep(new RoadGlow(SHIFT.length + 1))
  shade.begin()
  for (const { at: [x, z] } of SHIFT) shade.shade(end - z, x, 0.95, 0.8, 0.8)
  shade.shade(end - TROLLEY[1], TROLLEY[0], 1.3, 2.5, 0.6)
  shade.end()
  site.group.add(shade.mesh)

  const greeter = SHIFT.find(({ arms }) => arms === 'wave')!
  const m = new Modeler()
  forearm(m, greeter)
  const arm = site.add(m.build(), clinic, shadows)
  arm.applyMatrix4(spot(greeter).multiply(new THREE.Matrix4().makeTranslation(...ARMS.wave[0])))
  const rest = arm.quaternion.clone()
  site.everyFrame(() => { arm.quaternion.copy(rest).multiply(TURN.setFromAxisAngle(AXIS, Math.sin(air.uTime.value * WAVE.pace) * WAVE.reach)) })
}
