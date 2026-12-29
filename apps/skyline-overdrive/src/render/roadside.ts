import * as THREE from 'three'
import { Rng } from '../sim/rng'
import { BRIDGES, curvatureAt, GAP, RAMPS, ROAD_HALF_WIDTH, TRACK_END, TRACK_LENGTH, TRACK_START, TUNNEL } from '../sim/track'
import { air, AIR_UNIFORMS } from './atmosphere'
import { ADD_LIGHT } from './materials'
import { Modeler } from './modeling'
import { FIRST_LAMP, LAMP_GAP, RAIL } from './road'
import { RoadCopies, roadMatrix, roadPoint, type Placement } from './ribbon'
import { SignFaces, type SignId } from './signs'

/** Lamps, piers, signs, bridges and wreckage: everything that stands beside or over the road. */

const EDGE = ROAD_HALF_WIDTH
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const FLIP = new THREE.Matrix4().makeRotationY(Math.PI)

const inTunnel = (s: number, margin = 0) => s > TUNNEL.from - margin && s < TUNNEL.to + margin
const nearGap = (s: number, margin: number) => s > GAP.from - margin && s < GAP.to + margin
/** True where there is a street lamp at this distance. */
export const lampStands = (s: number) => !inTunnel(s, 6) && !nearGap(s, 12) && !onBridge(s)

const onBridge = (s: number, margin = 0) => BRIDGES.some(({ from, to }) => s > from - margin && s < to + margin)

function lampModel(): THREE.BufferGeometry {
  const m = new Modeler()
  m.paint(2, 0.5, 0.35).move(0, 0.2, 0, () => m.box(0.36, 0.5, 0.42))
  const mast = [v(0, 0, 0), v(0, 3, 0), v(-0.05, 6, 0), v(-0.4, 7.7, 0), v(-1.2, 8.6, 0), v(-2.5, 8.95, 0), v(-3.9, 9, 0)]
  m.paint(2, 0.45, 0.35).tube(mast, [0.11, 0.1, 0.09, 0.08, 0.07, 0.06, 0.05], 8)
  m.paint(2, 0.35, 0.9).move(-3.2, 8.97, 0, () => m.box(2.4, 0.09, 0.36))
  m.paint(5, 0.4, 0, 7).move(-3.2, 8.9, 0, () => m.box(2.2, 0.05, 0.26))
  return m.build()
}

/** Both rows of lamps, plus the soft cones of light that hang below them in cloud and at night. */
function lamps(structure: THREE.Material): { copies: RoadCopies[]; cone: THREE.Material } {
  const placements: Placement[] = []
  for (let s = FIRST_LAMP; s < TRACK_END - 100; s += LAMP_GAP) {
    if (!lampStands(s)) continue
    placements.push({ s, matrix: roadMatrix(s, EDGE + 0.42, 0.5) })
    placements.push({ s, matrix: roadMatrix(s, -EDGE - 0.42, 0.5).multiply(FLIP) })
  }
  const cone = new THREE.ShaderMaterial({
    uniforms: air,
    ...ADD_LIGHT,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vFace;
      varying float vDrop;
      void main() {
        vec4 world = instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vFace = normalize(mat3(instanceMatrix) * normal);
        vDrop = uv.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vFace;
      varying float vDrop;
      ${AIR_UNIFORMS}
      void main() {
        vec3 ray = vWorld - cameraPosition;
        float dist = length(ray);
        float soft = pow(abs(dot(ray / dist, normalize(vFace))), 2.2);
        float fall = pow(clamp(1.0 - vDrop, 0.0, 1.0), 1.7);
        float power = max(uStorm * 0.42, uNight * 0.13) * smoothstep(1.5, 9.0, dist) * exp(-dist * uFog * 0.55);
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * soft * fall * power, 1.0);
      }
    `,
  })
  const shape = new THREE.ConeGeometry(4.6, 8.8, 20, 1, true).translate(-3.2, 4.4, 0)
  // The cone's own coordinates run from 0 at the ground to 1 at the tip. Flip so 0 is the lamp.
  const uv = shape.getAttribute('uv')
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i))
  const cones = new RoadCopies(shape, cone, placements, 420, 20)
  cones.mesh.renderOrder = 7
  return { copies: [new RoadCopies(lampModel(), structure, placements, 520, 30), cones], cone }
}

/** The uprights that carry the handrail. */
function railPosts(structure: THREE.Material): RoadCopies {
  const m = new Modeler()
  const height = RAIL.top - 0.6
  m.paint(6, 0.45, 0.1).move(0, 0.6 + height / 2, 0, () => m.box(0.05, height, 0.075))
  const placements: Placement[] = []
  for (let s = TRACK_START + 6; s < TRACK_END - 6; s += 2.5) {
    if (nearGap(s, 0.5)) continue
    for (const side of [-1, 1]) placements.push({ s, matrix: roadMatrix(s, side * RAIL.x, 0) })
  }
  return new RoadCopies(m.build(), structure, placements, 240, 20)
}

function piers(structure: THREE.Material): RoadCopies {
  const m = new Modeler()
  m.paint(0, 0.88, 0)
  m.loft([
    { z: 0, y: 0, halfWidth: 6.4, halfHeight: 1.5, square: 6 },
    { z: 2.4, y: 0, halfWidth: 5.4, halfHeight: 1.5, square: 6 },
    { z: 7, y: 0, halfWidth: 2.7, halfHeight: 1.45, square: 6 },
    { z: 14, y: 0, halfWidth: 2.1, halfHeight: 1.5, square: 6 },
    { z: 110, y: 0, halfWidth: 3.2, halfHeight: 2.4, square: 6 },
  ], 24, false)
  // Lofts run along Z, so tip the column upright: Z becomes down.
  const geometry = m.build().rotateX(Math.PI / 2).translate(0, -2.5, 0)
  const placements: Placement[] = []
  for (let s = TRACK_START + 40; s < TRACK_END; s += 60) {
    if (inTunnel(s, 20) || nearGap(s, 14) || onBridge(s, -20)) continue
    placements.push({ s, matrix: roadMatrix(s, 0, 0, undefined, true) })
  }
  return new RoadCopies(geometry, structure, placements, 1500, 120)
}

/** Glowing arrows on the outside of every bend. */
function chevrons(structure: THREE.Material): RoadCopies {
  const m = new Modeler()
  m.paint(1, 0.6, 0.3).box(1.15, 1.15, 0.06)
  m.paint(3, 0.5, 0, 2.6)
  // Drawn on both faces, so turning the sign around reverses the arrow.
  for (const z of [0.045, -0.045]) {
    for (const flip of [1, -1]) m.place([-0.02, 0.21 * flip, z], [0, 0, -0.78 * flip], () => m.box(0.72, 0.2, 0.03))
  }
  m.paint(1, 0.5, 0.6).move(0, -0.85, 0, () => m.box(0.09, 0.7, 0.09))
  const placements: Placement[] = []
  for (let s = 0; s < TRACK_LENGTH; s += 15) {
    const bend = curvatureAt(s)
    if (Math.abs(bend) < 0.0016 || inTunnel(s, 25) || nearGap(s, 40)) continue
    // The outside of a right-hand bend is the left barrier.
    const matrix = roadMatrix(s, -Math.sign(bend) * (EDGE + 0.4), 2.05)
    placements.push({ s, matrix: bend < 0 ? matrix.multiply(FLIP) : matrix })
  }
  return new RoadCopies(m.build(), structure, placements, 260, 20)
}

function gantry(m: Modeler, signs: SignFaces, s: number, faces: Array<{ id: SignId; x: number; width: number }>, glow = 0.35): void {
  const matrix = roadMatrix(s, 0, 0)
  m.at(matrix, () => {
    const reach = EDGE + 1.1
    m.paint(2, 0.45, 0.8)
    m.mirror(() => {
      m.rod([reach, -1.2, 0], [reach, 8.4, 0], [0.2, 0.17], 10)
      m.paint(0, 0.85, 0).move(reach, 0.1, 0, () => m.box(0.9, 1.5, 0.9))
      m.paint(2, 0.45, 0.8)
    })
    for (const [h, z] of [[7.1, -0.45], [8.3, -0.45], [7.1, 0.45], [8.3, 0.45]]) m.rod([-reach, h, z], [reach, h, z], 0.075, 6)
    const bays = 10
    for (let i = 0; i < bays; i += 1) {
      const a = -reach + (reach * 2 * i) / bays
      const b = -reach + (reach * 2 * (i + 1)) / bays
      const [low, high] = i % 2 ? [7.1, 8.3] : [8.3, 7.1]
      for (const z of [-0.45, 0.45]) m.rod([a, low, z], [b, high, z], 0.045, 5)
      m.rod([a, 7.1, -0.45], [a, 7.1, 0.45], 0.04, 5)
    }
  })
  for (const { id, x, width } of faces) {
    const face = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, 7.75, 0.66))
    const height = signs.add(id, face, width, glow)
    m.at(face, () => m.paint(1, 0.6, 0.4).move(0, 0, -0.05, () => m.box(width + 0.16, height + 0.16, 0.07)))
  }
}

const PYLON_GAP = 62

/** The tall towers of a cable-stayed bridge. */
function pylons(m: Modeler, from: number, to: number): void {
  const reach = EDGE + 1.7
  for (const s of [from + PYLON_GAP, to - PYLON_GAP]) {
    m.at(roadMatrix(s, 0, 0, undefined, true), () => {
      m.mirror(() => {
        const leg = [v(reach + 1.2, -95, 0), v(reach + 0.8, -3, 0), v(reach + 0.4, 14, 0), v(4.4, 46, 0), v(1.7, 70, 0)]
        m.paint(6, 0.6, 0).tube(leg, [2.1, 1.35, 1.2, 0.95, 0.75], 6)
        // A line of light up the inside of each leg.
        m.paint(7, 0.4, 0, 2.4).tube([v(reach - 0.8, 1.5, 0.2), v(reach - 0.85, 14, 0.2), v(3.5, 45, 0.2)], 0.09, 5)
      })
      m.paint(6, 0.6, 0)
      m.move(0, -4.4, 0, () => m.box(reach * 2 + 2, 2.6, 2.6))
      m.move(0, 15.5, 0, () => m.box(reach * 2 + 0.4, 1.7, 1.7))
      m.move(0, 44, 0, () => m.box(8.6, 1.5, 1.5))
      m.move(0, 72, 0, () => m.box(3.4, 5, 1.7))
      m.paint(4, 0.4, 0, 8).move(0, 75.2, 0, () => m.ball(0.5, 6, 8))
    })
  }
}

/**
 * Fans of cable that flick past at speed. They are lit from inside, warm by day and cool by night,
 * because bare steel against a bright sky is nothing but black lines.
 */
function cables(m: Modeler, from: number, to: number, step: number, lamp: number): void {
  for (const s of [from + PYLON_GAP, to - PYLON_GAP]) {
    for (const side of [-1, 1]) {
      for (const way of [-1, 1]) {
        for (let along = step; along <= PYLON_GAP; along += step) {
          const climb = along / PYLON_GAP
          const foot = roadPoint(s + way * along, side * (EDGE + 0.62), 0.5)
          const outward = roadPoint(s, side * (3.4 - climb * 1.9), 0).sub(roadPoint(s, 0, 0))
          const top = roadPoint(s, 0, 0).add(v(0, 38 + climb * 31, 0)).add(outward)
          m.paint(lamp, 0.5, 0, 1.7).tube([foot, top], 0.055, 5, false)
          m.paint(6, 0.5, 0.1).tube([foot, foot.clone().lerp(top, 0.03)], 0.11, 6)
        }
      }
    }
  }
}

/** Steel kickers in one lane, and the snapped, tilted deck before the gap. */
function rampBody(m: Modeler, from: number, length: number, x: number, halfWidth: number, height: number): void {
  const lip = [-1, 1].map((side) => roadPoint(from + length, x + side * halfWidth, height))
  const foot = [-1, 1].map((side) => roadPoint(from, x + side * halfWidth, 0.01))
  const base = [-1, 1].map((side) => roadPoint(from + length, x + side * halfWidth, -0.4))
  m.paint(1, 0.55, 0.65).face([foot[0], foot[1], lip[1], lip[0]])
  m.face([foot[1], base[1], lip[1]])
  m.face([foot[0], lip[0], base[0]])
  m.paint(1, 0.7, 0.4).face([base[1], base[0], lip[0], lip[1]])
  // Lit edges so the ramp reads from far away.
  m.paint(3, 0.5, 0, 2)
  for (const side of [0, 1]) m.tube([foot[side], lip[side]], 0.09, 6)
  m.tube([lip[0], lip[1]], 0.09, 6)
}

function brokenEdge(m: Modeler, s: number, away: 1 | -1, lift: number, rng: Rng): void {
  const outline = [
    v(EDGE + 0.6, -0.1, 0), v(EDGE + 0.6, -0.5, 0), v(EDGE - 1.6, -0.95, 0), v(EDGE - 3, -2.6, 0),
    v(-EDGE + 3, -2.6, 0), v(-EDGE + 1.6, -0.95, 0), v(-EDGE - 0.6, -0.5, 0), v(-EDGE - 0.6, -0.1, 0),
  ]
  m.at(roadMatrix(s, 0, 0), () => {
    // Close the end of the girder. `away` is 1 when the gap is ahead of this edge.
    m.paint(0, 0.95, 0).face(away === 1 ? [...outline].reverse() : outline)
    for (let i = 0; i < 26; i += 1) {
      const x = rng.range(-EDGE, EDGE)
      const depth = rng.range(0.5, 2.6)
      const h = rng.range(-2.3, -0.35) + (rng.chance(0.4) ? lift : 0)
      m.place([x, h, -away * depth * 0.4], [rng.range(-0.5, 0.5), rng.range(-0.6, 0.6), rng.range(-0.4, 0.4)], () =>
        m.box(rng.range(0.7, 2.6), rng.range(0.25, 0.8), depth))
    }
    m.paint(4, 0.7, 0.6)
    for (let i = 0; i < 30; i += 1) {
      const x = rng.range(-EDGE, EDGE)
      const h = rng.range(-1.6, -0.2) + lift * 0.7
      const long = rng.range(0.9, 2.8)
      const droop = rng.range(-1.4, 0.2)
      m.tube([v(x, h, 0), v(x + rng.range(-0.2, 0.2), h, -away * long * 0.5), v(x + rng.range(-0.4, 0.4), h + droop, -away * long)], 0.028, 4)
    }
  })
}

/** A screen on a mast beside the road, turned towards the riders. */
function billboard(m: Modeler, signs: SignFaces, s: number, side: 1 | -1, id: SignId): void {
  const width = 15
  const matrix = roadMatrix(s, side * (EDGE + 13), 9, undefined, true).multiply(new THREE.Matrix4().makeRotationY(side * -0.42))
  const height = signs.add(id, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.45)), width, 1.3)
  m.at(matrix, () => {
    m.paint(1, 0.5, 0.6).box(width + 0.7, height + 0.7, 0.8)
    m.paint(2, 0.5, 0.7).rod([0, -height / 2, -0.8], [0, -90, -0.8], [0.7, 1.2], 12)
    m.move(0, 0, -0.6, () => m.box(2.4, height * 0.8, 0.5))
  })
}

function finishGate(m: Modeler, signs: SignFaces, s: number, id: SignId): void {
  const matrix = roadMatrix(s, 0, 0)
  m.at(matrix, () => {
    m.mirror(() => {
      m.paint(1, 0.45, 0.7).move(EDGE + 1.9, 5.2, 0, () => m.box(1.5, 13.4, 1.8))
      m.paint(7, 0.4, 0, 2.6).move(EDGE + 1.1, 5.2, 0.6, () => m.box(0.08, 11, 0.16))
      m.paint(7, 0.4, 0, 2.6).move(EDGE + 1.1, 5.2, -0.6, () => m.box(0.08, 11, 0.16))
    })
    m.paint(1, 0.45, 0.7).move(0, 10.4, 0, () => m.box(EDGE * 2 + 5.4, 3, 1.5))
    m.paint(3, 0.4, 0, 2.6).move(0, 8.8, 0.5, () => m.box(EDGE * 2 + 2.2, 0.1, 0.2))
  })
  signs.add(id, matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 10.4, 0.8)), 19, 1.1)
}

export interface Roadside {
  group: THREE.Group
  update: (s: number) => void
  dispose: () => void
}

export function createRoadside(structure: THREE.Material, signs: SignFaces, cableStep: number): Roadside {
  const rng = new Rng(77)
  const group = new THREE.Group()
  const { copies: lampCopies, cone } = lamps(structure)
  const copies = [...lampCopies, railPosts(structure), piers(structure), chevrons(structure)]
  copies.forEach(({ mesh }) => group.add(mesh))

  const props: THREE.BufferGeometry[] = []
  // Only big, solid things throw shadows. A real sun blurs the shadow of a pole away to nothing.
  const piece = (draw: (m: Modeler) => void, { cast = false, receive = true } = {}) => {
    const m = new Modeler()
    draw(m)
    const mesh = new THREE.Mesh(m.build(), structure)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    props.push(mesh.geometry)
    group.add(mesh)
  }

  piece((m) => gantry(m, signs, 95, [{ id: 'golden', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }]))
  piece((m) => gantry(m, signs, 1120, [{ id: 'atrium', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }]))
  piece((m) => gantry(m, signs, 1880, [{ id: 'thunderhead', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }]))
  piece((m) => gantry(m, signs, 2120, [{ id: 'storm', x: 0, width: 9.5 }], 0.8))
  piece((m) => gantry(m, signs, 2470, [{ id: 'bridgeOut', x: 0, width: 9.5 }], 1.1))
  piece((m) => gantry(m, signs, 3030, [{ id: 'afterdark', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7))
  piece((m) => {
    billboard(m, signs, 330, -1, 'boardTool')
    billboard(m, signs, 1010, 1, 'boardHotel')
    billboard(m, signs, 1780, -1, 'boardTow')
    billboard(m, signs, 2250, 1, 'boardNoodle')
    billboard(m, signs, 2585, 1, 'boardGravity')
    billboard(m, signs, 3420, -1, 'boardRadio')
    billboard(m, signs, 3960, 1, 'boardTool')
    billboard(m, signs, 4270, -1, 'boardGravity')
  })
  piece((m) => finishGate(m, signs, 14, 'start'))
  piece((m) => finishGate(m, signs, TRACK_LENGTH, 'finish'))
  BRIDGES.forEach(({ from, to }, i) => {
    piece((m) => pylons(m, from, to), { cast: true })
    piece((m) => cables(m, from, to, cableStep, i === 0 ? 5 : 7), { receive: false })
  })
  for (const { from, length, x, halfWidth, height } of RAMPS) {
    piece((m) => rampBody(m, from, length, x, Math.min(halfWidth, EDGE - 0.02), height), { cast: true })
  }
  piece((m) => {
    brokenEdge(m, GAP.from, 1, 2.6, rng)
    brokenEdge(m, GAP.to, -1, 0, rng)
  })

  return {
    group,
    update: (s) => {
      copies.forEach((copy) => copy.update(s))
      lampCopies[1].mesh.visible = air.uStorm.value > 0.02 || air.uNight.value > 0.02
    },
    dispose: () => {
      props.forEach((geometry) => geometry.dispose())
      copies.forEach(({ mesh }) => mesh.geometry.dispose())
      cone.dispose()
    },
  }
}
