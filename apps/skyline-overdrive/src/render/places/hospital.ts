import * as THREE from 'three'
import { lerp } from '../../sim/math'
import { ROAD_HALF_WIDTH } from '../../sim/track'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'
import { ADD_LIGHT } from '../materials'
import { Modeler } from '../modeling'
import { roadMatrix, sweep, type SweepPart } from '../ribbon'
import { outline, type TowerPlan } from './city'
import { BASE, WallBuilder, WARDS, type Facade } from './facade'
import { CONCRETE, COOL_LAMP, RED, STEEL, WARM_LAMP, WHITE } from './paint'
import type { HallLight } from './scenery'
import type { Site } from './site'
import { archedBeam, archLine, CANDLE } from './suspension'

/** Where the story ends: a white hospital over the clouds that holds its arms out to the road, with a beating heart of light as wide as a street. */

/** What the hall is painted with. It comes from the paint of the atrium. */
const [STONE, BRONZE, BRASS, CORAL, BRIGHT, TEAL] = [0, 1, 2, 5, 6, 7]
export const HOSPITAL_LIGHT: HallLight = { gap: 16, height: 11.4, aside: 0, power: 230, tone: [1, 0.94, 0.88], glow: [0.74, 0.73, 0.76], lift: 0.25 }

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const EDGE = ROAD_HALF_WIDTH
/** The hall that the road rolls into: half its width, and its ceiling. */
const WALL = 13
const CEILING = 14
/** Floors are this high, all over the building. */
const FLOOR = 3.3
/** The tower over the hall. */
const TOWER = { width: 54, depth: 40, foot: 19, top: 19 + FLOOR * 62, taper: 0.24 } as const
const LOOK: Facade = [WARDS, 0.43, 1]
/** The two arms curve round the road. They get lower towards the ends. */
const ARM = { radius: 196, deep: 26, from: 0.135, to: 0.93, pieces: 14, floors: [27, 27, 25, 25, 22, 22, 19, 19, 15, 15, 11, 11, 8, 8] } as const
const HEART = { high: 178, wide: 50 } as const

/** Clean white walls that give off a little light of their own. */
const CLEAN = [BRIGHT, 0.3, 0, 0.12] as const
const HALL: SweepPart[] = [
  { surface: CLEAN, outline: [[-WALL, 0.1], [-EDGE - 0.6, 0.1]] },
  { surface: CLEAN, outline: [[EDGE + 0.6, 0.1], [WALL, 0.1]] },
  { surface: CLEAN, outline: [[WALL, 0.1], [WALL, CEILING]] },
  { surface: CLEAN, outline: [[-WALL, CEILING], [-WALL, 0.1]] },
  { surface: CLEAN, outline: [[WALL, CEILING], [-WALL, CEILING]] },
  { surface: [TEAL, 0.4, 0, 1.4], outline: [[WALL - 0.04, 1.9], [WALL - 0.04, 2.3]] },
  { surface: [TEAL, 0.4, 0, 1.4], outline: [[-WALL + 0.04, 2.3], [-WALL + 0.04, 1.9]] },
  ...[-6.5, 0, 6.5].map((x): SweepPart => ({ surface: [BRIGHT, 0.5, 0, 2.4], outline: [[x + 0.5, CEILING - 0.06], [x - 0.5, CEILING - 0.06]] })),
]
/** Metres between two pillars in the hall. */
const BAY = 9

/** Someone in a long coat, waiting. Facing the road. */
function person(m: Modeler, x: number, z: number, tall: number, coat: number, wave = 0): void {
  m.place([x, 0.1, z], [0, x * 0.06, 0], () => {
    const s = tall / 1.75
    const slice = (y: number, halfWidth: number, halfHeight: number) => ({ z: y * s, y: 0, halfWidth: halfWidth * s, halfHeight: halfHeight * s, square: 2.6 })
    m.paint(BRONZE, 0.8, 0).mirror(() => m.rod([0.1 * s, 0, 0], [0.09 * s, 0.85 * s, 0], [0.065 * s, 0.09 * s], 8).move(0.1 * s, 0.05, 0.06 * s, () => m.box(0.1 * s, 0.1, 0.27 * s)))
    m.paint(coat, 0.75, 0).place([0, 0, 0], [-Math.PI / 2, 0, 0], () => m.loft([slice(0.52, 0.21, 0.15), slice(0.8, 0.18, 0.13), slice(1.05, 0.16, 0.115), slice(1.32, 0.2, 0.125), slice(1.44, 0.17, 0.1), slice(1.5, 0.07, 0.07)], 14))
    m.mirror((side) => {
      const up = side === 1 ? wave : 0
      const hand: [number, number, number] = up ? [0.42 * s, 1.95 * s, 0.08 * s] : [0.3 * s, 0.86 * s, 0.06 * s]
      const elbow: [number, number, number] = up ? [0.44 * s, 1.56 * s, 0.04 * s] : [0.29 * s, 1.12 * s, -0.02 * s]
      m.paint(coat, 0.75, 0).rod([0.2 * s, 1.4 * s, 0], elbow, [0.062 * s, 0.05 * s], 8).rod(elbow, hand, [0.05 * s, 0.04 * s], 8)
      m.paint(CORAL, 0.6, 0).move(...hand, () => m.ball(0.05 * s, 6, 8))
    })
    m.paint(CORAL, 0.6, 0).move(0, 1.63 * s, 0, () => m.ball([0.085 * s, 0.115 * s, 0.1 * s], 10, 12))
    m.paint(BRONZE, 0.7, 0).move(0, 1.68 * s, -0.018 * s, () => m.ball([0.095 * s, 0.1 * s, 0.105 * s], 8, 12))
  })
}

/** The doors at the far end, full of light, and the people who have been up all night. */
function welcome(m: Modeler, end: number): void {
  m.paint(...CLEAN).move(0, CEILING / 2, end, () => m.box(WALL * 2, CEILING, 1))
  m.paint(BRIGHT, 0.4, 0, 1.15).move(0, 4.1, end + 0.6, () => m.box(11, 8, 0.2))
  m.paint(TEAL, 0.4, 0, 2.4).move(0, 8.4, end + 0.7, () => m.box(12, 0.3, 0.3))
  m.paint(BRASS, 0.4, 0.4)
  for (const x of [-5.6, -1.85, 1.85, 5.6]) m.move(x, 4.1, end + 0.75, () => m.box(0.18, 8, 0.12))
  person(m, 0.9, end + 11, 1.82, BRIGHT, 1)
  person(m, -1.5, end + 9.4, 1.7, TEAL)
  person(m, 3, end + 8.6, 1.66, TEAL)
  person(m, -4.2, end + 7.8, 1.78, BRIGHT)
  // A trolley, ready for what is in the box.
  m.move(-2.6, 0.1, end + 10.4, () => {
    m.paint(STONE, 0.4, 0.6).mirror(() => { for (const z of [-0.8, 0.8]) m.rod([0.3, 0, z], [0.3, 0.8, z], 0.025, 6) })
    m.paint(BRIGHT, 0.6, 0).move(0, 0.86, 0, () => m.box(0.72, 0.12, 1.9))
    m.paint(TEAL, 0.5, 0).move(0, 0.95, 0.5, () => m.box(0.6, 0.08, 0.7))
  })
}

const HEART_VERTEX = /* glsl */ `
varying vec2 vCard;
varying vec3 vWorld;
void main() {
  vCard = uv * 2.0 - 1.0;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const HEART_FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
varying vec2 vCard;
varying vec3 vWorld;
/** How far a point is from the edge of a heart that is about 1 high. Inside is negative. */
float heart(vec2 p) {
  p = vec2(abs(p.x), p.y + 0.56);
  if (p.x + p.y > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
  vec2 side = p - 0.5 * max(p.x + p.y, 0.0);
  vec2 tip = p - vec2(0.0, 1.0);
  return sqrt(min(dot(tip, tip), dot(side, side))) * sign(p.x - p.y);
}
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 along = b - a;
  return length(p - a - along * clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0));
}
/** How far a point is from the line that one heartbeat draws on a screen. */
float trace(vec2 p) {
  const vec2 spots[11] = vec2[](vec2(-0.7, 0.0), vec2(-0.33, 0.0), vec2(-0.27, 0.07), vec2(-0.21, 0.0), vec2(-0.14, 0.0), vec2(-0.09, -0.08), vec2(-0.01, 0.3), vec2(0.1, -0.26), vec2(0.17, 0.0), vec2(0.24, 0.07), vec2(0.31, 0.0));
  float near = segment(p, spots[10], vec2(0.7, 0.0));
  for (int i = 0; i < 10; i++) near = min(near, segment(p, spots[i], spots[i + 1]));
  return near;
}
void main() {
  float beat = fract(uTime * 1.15);
  float squeeze = exp(-beat * 7.0) + 0.6 * exp(-max(beat - 0.27, 0.0) * 8.0) * step(0.27, beat);
  vec2 p = vCard * 0.86 / (1.0 + 0.045 * squeeze);
  float d = heart(p);
  float dist = length(vWorld - cameraPosition);
  float thin = max(0.012, dist * uPixel * 0.034);
  float rim = exp(-pow((d + 0.02) / thin, 2.0)) + 0.4 * exp(-pow((d + 0.09) / thin, 2.0));
  float inside = smoothstep(0.012, -0.012, d);
  float line = exp(-pow(trace(p - vec2(0.0, 0.06)) / (thin * 0.7), 2.0)) * smoothstep(-0.1, -0.13, d);
  // A bright dot runs along the line, with a tail behind it.
  float behind = fract(uTime * 0.55 - p.x * 1.05);
  float glow = exp(-max(d, 0.0) * 7.0) * (1.0 - smoothstep(0.75, 1.0, max(abs(vCard.x), abs(vCard.y))));
  vec3 red = vec3(1.0, 0.05, 0.15);
  vec3 c = red * mix(glow * (0.24 + 0.4 * squeeze), (0.34 + 0.5 * squeeze) * (0.7 + 0.7 * p.y + 0.9 * exp(d * 9.0)), inside);
  c += (red * 2.0 + vec3(0.7, 0.2, 0.26)) * rim * (1.3 + squeeze * 1.1);
  c += vec3(1.0, 0.82, 0.8) * line * (0.7 + 3.2 * exp(-behind * 5.0));
  float clear = exp(-hazeTo(vWorld, cameraPosition, dist) * 0.4);
  gl_FragColor = vec4(c * clear, inside * 0.86 * clear);
}
`

/** It hides what is behind it, and still throws its light over everything around it. */
export const heartMaterial = (): THREE.Material =>
  new THREE.ShaderMaterial({ vertexShader: HEART_VERTEX, fragmentShader: HEART_FRAGMENT, uniforms: air, ...ADD_LIGHT, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })

/** One spot on the arms: `turn` along the curve, and how far out from the inside of it. */
const onArm = (turn: number, out: number, y: number) => v(Math.sin(turn) * (ARM.radius + out), y, ARM.radius - Math.cos(turn) * (ARM.radius + out))

function arms(walls: WallBuilder, m: Modeler, matrix: THREE.Matrix4, ground: number): void {
  const place = (point: THREE.Vector3) => point.applyMatrix4(matrix)
  const turn = (i: number) => lerp(ARM.from, ARM.to, i / ARM.pieces)
  for (const side of [-1, 1]) {
    ARM.floors.forEach((floors, i) => {
      const top = floors * FLOOR
      const [a, b] = [turn(i) * side, turn(i + 1) * side]
      const facing = (at: number) => v(-Math.sin(at), 0, Math.cos(at)).transformDirection(matrix)
      const wide = ((turn(1) - turn(0)) * ARM.radius)
      const wall = (from: number, to: number, outs: [number, number], ways: [THREE.Vector3, THREE.Vector3], across: [number, number], low: number) => walls.panel(
        [place(onArm(from, outs[0], low)), place(onArm(to, outs[1], low)), place(onArm(to, outs[1], top)), place(onArm(from, outs[0], top))],
        ways, across, [low - BASE + ground, top - BASE + ground], LOOK,
      )
      wall(a, b, [0, 0], [facing(a), facing(b)], [i * wide, (i + 1) * wide], BASE - ground)
      // Where the next piece is lower, the end shows.
      const after = (ARM.floors[i + 1] ?? 0) * FLOOR
      if (after < top) {
        const along = v(Math.cos(b) * side, 0, Math.sin(b) * side).transformDirection(matrix)
        wall(b, b, [0, ARM.deep], [along, along], [0, ARM.deep], after === 0 ? BASE - ground : after)
      }
      const slab = (y: number, thick: number, reach: number) => {
        const middle = onArm((a + b) / 2, ARM.deep / 2 - reach / 2, y)
        m.place([middle.x, middle.y, middle.z], [0, -(a + b) / 2, 0], () => m.box(wide * 1.015 + (reach * wide) / ARM.radius, thick, ARM.deep + reach))
      }
      m.paint(WHITE, 0.7, 0)
      slab(top + 0.5, 1.6, 2.4)
      for (let floor = 1; floor < floors; floor += 1) slab(floor * FLOOR, 0.5, 1.5)
      if (after < top) return
      m.paint(CONCRETE, 0.85, 0)
      slab(top + 2.6, 3, -11)
    })
  }
}

/** A round pad with a light every few steps, on one of the roofs. */
function helipad(m: Modeler, turn: number, high: number): void {
  const spot = onArm(turn, ARM.deep / 2, high)
  m.move(spot.x, spot.y, spot.z, () => {
    m.paint(STEEL, 0.6, 0.3).place([0, 2.4, 0], [0, 0, Math.PI / 2], () => m.spin([[0.01, 0.4], [12, 0.4], [12, -0.4], [0.01, -0.4]], 32))
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2
      m.paint(i % 2 ? COOL_LAMP : WARM_LAMP, 0.4, 0, 7).move(Math.cos(angle) * 11.6, 3, Math.sin(angle) * 11.6, () => m.ball(0.32, 5, 7))
    }
    m.paint(STEEL, 0.5, 0.5).rod([0, 0, 0], [0, 2.4, 0], 2, 12)
  })
}

export function buildHospital(site: Site): void {
  const { track, signs, surfaces: { atrium, facade } } = site
  const [hall] = track.course.halls
  const matrix = roadMatrix(hall.from, 0, 0, undefined, true)
  const ground = matrix.elements[13]
  const long = hall.to - hall.from
  const shift = (x: number, y: number, z: number) => matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))

  // Keeps the sun out.
  const shadow = { cast: true }
  site.add(sweep(HALL, hall.from - 1, hall.to, 6), atrium, shadow)
  site.piece((m) => m.at(matrix, () => {
    welcome(m, -long + 5)
    for (let z = -BAY / 2; z > -long + 8; z -= BAY) {
      m.mirror(() => {
        m.paint(STONE, 0.5, 0).move(WALL - 0.3, CEILING / 2, z, () => m.box(0.8, CEILING, 0.8))
        m.paint(BRIGHT, 0.4, 0, 0.8).move(WALL - 0.05, 7.3, z - BAY / 2, () => m.box(0.1, 7.4, BAY - 2.6))
      })
    }
  }), shadow, atrium)

  const walls = new WallBuilder()
  const block = (left: number, right: number, low: number, high: number) => {
    const at = (y: number) => [[left, 0], [right, 0], [right, -long], [left, -long]].map(([x, z]) => v(x, y, z).applyMatrix4(matrix))
    walls.storey(at(low), at(high), LOOK, false)
  }
  const out = TOWER.width / 2 + 3
  for (const side of [-1, 1]) block(Math.min(side * (WALL + 1.5), side * out), Math.max(side * (WALL + 1.5), side * out), BASE - ground, TOWER.foot - 4)
  const heading = Math.atan2(matrix.elements[2], matrix.elements[0])
  const middle = v(0, 0, -TOWER.depth / 2 - 2).applyMatrix4(matrix)
  const plan: TowerPlan = { x: middle.x, z: middle.z, radius: 0, turn: -heading, width: TOWER.width, depth: TOWER.depth, top: 0, style: WARDS, seed: LOOK[1], tint: LOOK[2] }
  const levels = 10
  const scale = (t: number) => 1 - TOWER.taper * t * t
  const ring = (t: number) => outline(plan, 32, 4.5, scale(t), 0, ground + lerp(TOWER.foot, TOWER.top, t))
  for (let i = 0; i < levels; i += 1) walls.storey(ring(i / levels), ring((i + 1) / levels), LOOK, true)

  site.piece((m) => {
    m.at(matrix, () => {
      arms(walls, m, matrix, ground)
      m.paint(WHITE, 0.6, 0)
      // A white frame round the way in, and a roof in front of it.
      m.mirror(() => m.move(WALL + 3, TOWER.foot / 2 - 10, 1.5, () => m.box(5, TOWER.foot + 20, 5)))
      archedBeam(m, { half: WALL + 1, low: 9.5, rise: 4.3, high: TOWER.foot, deep: 4 })
      m.move(0, TOWER.foot + 0.6, -long / 2 + 3, () => m.box(out * 2 + 4, 3.4, long + 10))
      for (const t of [1 / 3, 2 / 3, 1]) {
        const slice = (z: number, grow: number) => ({ z, y: 0, halfWidth: (TOWER.width / 2) * scale(t) + grow, halfHeight: (TOWER.depth / 2) * scale(t) + grow, square: 4.5 })
        m.place([0, lerp(TOWER.foot, TOWER.top, t), -TOWER.depth / 2 - 2], [-Math.PI / 2, 0, 0], () => m.loft([slice(-1.4, 0.9), slice(1.4, 0.9)], 32))
      }
      m.paint(CONCRETE, 0.8, 0).move(0, TOWER.top + 5, -TOWER.depth / 2 - 2, () => m.box(22, 9, 16))
      m.paint(WHITE, 0.5, 0.2).rod([0, TOWER.top + 8, -TOWER.depth / 2], [0, TOWER.top + 44, -TOWER.depth / 2], [0.9, 0.12], 8)
      m.paint(RED, 0.4, 0, 9).move(0, TOWER.top + 44, -TOWER.depth / 2, () => m.ball(1, 8, 10))
      helipad(m, 0.62, ARM.floors[8] * FLOOR + 1)
    })
  }, shadow)
  site.add(walls.build(), facade, shadow)

  signs.add('hospital', shift(0, TOWER.foot + 0.6, 8.1), 27, 2.4)
  signs.add('emergency', shift(0, 10.4, -long + 5.7), 11, 3)

  const heart = site.add(new THREE.PlaneGeometry(1, 1), site.surfaces.heart)
  heart.applyMatrix4(shift(0, HEART.high, 6).multiply(new THREE.Matrix4().makeScale(HEART.wide * 1.7, HEART.wide * 1.7, 1)))
  heart.renderOrder = 8
  site.halos.shine(v(0, HEART.high, 14).applyMatrix4(matrix), 95, [0.7, 0.05, 0.14])

  const line = (points: readonly THREE.Vector3[]) => points.map((point) => point.clone().applyMatrix4(matrix))
  site.tubes.bend(line(archLine(WALL, 9.5, 4.3, 4.2)), CANDLE, { radius: 0.2, power: 1.6 })
  for (const side of [-1, 1]) {
    site.tubes.bend(line([v(side * WALL, 0.4, 4.2), v(side * WALL, 9.5, 4.2)]), CANDLE, { radius: 0.2, power: 1.6 })
    // A line of light along the edge of every roof.
    const edge = ARM.floors.flatMap((floors, i) => [i, i + 1].map((at) => onArm(lerp(ARM.from, ARM.to, at / ARM.pieces) * side, -2.6, floors * FLOOR + 0.6)))
    site.tubes.bend(line(edge), CANDLE, { radius: 0.22, power: 1.2 })
  }
}
