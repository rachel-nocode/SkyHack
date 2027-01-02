import * as THREE from 'three'
import { Rng } from '../../sim/rng'
import { ROAD_HALF_WIDTH, type Ramp } from '../../sim/track'
import { air, AIR_UNIFORMS } from '../atmosphere'
import { ADD_LIGHT } from '../materials'
import { Modeler } from '../modeling'
import { roadMatrix, roadPoint, type Placement } from '../ribbon'
import { AMBER, CONCRETE, DARK_STEEL, RED, STEEL, TINTED, WHITE } from './paint'
import { RAIL } from './road'
import { FIRST_LAMP, ground, LAMP_GAP } from './road-surfaces'
import type { Tone } from './scenery'
import type { Site } from './site'

/** What every road has standing beside it: lamps, piers, arrows on the bends, ramps, and the ends of a broken bridge. */

const EDGE = ROAD_HALF_WIDTH
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Turns something round to face the other way. */
export const FLIP = new THREE.Matrix4().makeRotationY(Math.PI)

/** True where there is a street lamp at this distance. */
export const lampStands = (site: Site, s: number) => !site.indoors(s, 6) && !site.nearGap(s, 12) && !site.onBridge(s)

function lampModel(): THREE.BufferGeometry {
  const m = new Modeler()
  m.paint(STEEL, 0.5, 0.35).move(0, 0.2, 0, () => m.box(0.36, 0.5, 0.42))
  const mast = [v(0, 0, 0), v(0, 3, 0), v(-0.05, 6, 0), v(-0.4, 7.7, 0), v(-1.2, 8.6, 0), v(-2.5, 8.95, 0), v(-3.9, 9, 0)]
  m.paint(STEEL, 0.45, 0.35).tube(mast, [0.11, 0.1, 0.09, 0.08, 0.07, 0.06, 0.05], 8)
  m.paint(STEEL, 0.35, 0.9).move(-3.2, 8.97, 0, () => m.box(2.4, 0.09, 0.36))
  m.paint(TINTED, 0.4, 0, 7).move(-3.2, 8.9, 0, () => m.box(2.2, 0.05, 0.26))
  return m.build()
}

/** The soft cones of light that hang below the lamps in cloud and at night. */
export function lampConeMaterial(): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { ...air, uStreet: ground.uStreet },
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
        gl_Position = projectionMatrix * (viewMatrix * world);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vFace;
      varying float vDrop;
      uniform vec3 uStreet;
      ${AIR_UNIFORMS}
      void main() {
        vec3 ray = vWorld - cameraPosition;
        float dist = length(ray);
        float soft = pow(abs(dot(ray / dist, normalize(vFace))), 2.2);
        float fall = pow(clamp(1.0 - vDrop, 0.0, 1.0), 1.7);
        float power = max(uStorm * 0.42, uNight * 0.13) * smoothstep(1.5, 9.0, dist) * exp(-dist * uFog * 0.55);
        gl_FragColor = vec4(chill(uStreet * soft * fall * power, dist), 1.0);
      }
    `,
  })
}

/** Both rows of street lamps. The lamps themselves are a paler shade of the light they give. */
function lamps(site: Site, street: Tone): void {
  const { track, surfaces: { structure, lampCone } } = site
  const placements: Placement[] = []
  const tint = new THREE.Color(...street).lerp(new THREE.Color(1, 1, 1), 0.5)
  for (let s = FIRST_LAMP; s < Math.min(track.end - 100, track.paved); s += LAMP_GAP) {
    if (!lampStands(site, s)) continue
    placements.push({ s, tint, matrix: roadMatrix(s, EDGE + 0.42, 0.5) })
    placements.push({ s, tint, matrix: roadMatrix(s, -EDGE - 0.42, 0.5).multiply(FLIP) })
  }
  const shape = new THREE.ConeGeometry(4.6, 8.8, 20, 1, true).translate(-3.2, 4.4, 0)
  // The cone's own coordinates run from 0 at the ground to 1 at the tip. Flip so 0 is the lamp.
  const uv = shape.getAttribute('uv')
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i))
  site.copies(lampModel(), structure, placements, 520, 30)
  const { mesh: cones } = site.copies(shape, lampCone, placements, 420, 20)
  cones.renderOrder = 7
  site.everyFrame(() => {
    cones.visible = air.uStorm.value > 0.02 || air.uNight.value > 0.02
  })
}

/** The uprights that carry the handrail. */
function railPosts(site: Site): void {
  const { track } = site
  const m = new Modeler()
  const height = RAIL.top - 0.6
  m.paint(WHITE, 0.45, 0.1).move(0, 0.6 + height / 2, 0, () => m.box(0.05, height, 0.075))
  const placements: Placement[] = []
  for (let s = track.start + 6; s < Math.min(track.end - 6, track.paved); s += 2.5) {
    if (site.nearGap(s, 0.5)) continue
    for (const side of [-1, 1]) placements.push({ s, matrix: roadMatrix(s, side * RAIL.x, 0) })
  }
  site.copies(m.build(), site.surfaces.structure, placements, 240, 20)
}

function piers(site: Site): void {
  const { track } = site
  const m = new Modeler()
  m.paint(CONCRETE, 0.88, 0)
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
  for (let s = track.start + 40; s < track.paved; s += 60) {
    if (site.indoors(s, 20) || site.nearGap(s, 14) || site.onBridge(s, -20)) continue
    placements.push({ s, matrix: roadMatrix(s, 0, 0, undefined, true) })
  }
  site.copies(geometry, site.surfaces.structure, placements, 1500, 120)
}

/** Glowing arrows on the outside of every bend. */
function chevrons(site: Site): void {
  const { track } = site
  const m = new Modeler()
  m.paint(DARK_STEEL, 0.6, 0.3).box(1.15, 1.15, 0.06)
  m.paint(AMBER, 0.5, 0, 2.6)
  // Drawn on both faces, so turning the sign around reverses the arrow.
  for (const z of [0.045, -0.045]) {
    for (const flip of [1, -1]) m.place([-0.02, 0.21 * flip, z], [0, 0, -0.78 * flip], () => m.box(0.72, 0.2, 0.03))
  }
  m.paint(DARK_STEEL, 0.5, 0.6).move(0, -0.85, 0, () => m.box(0.09, 0.7, 0.09))
  const placements: Placement[] = []
  for (let s = 0; s < track.course.length; s += 15) {
    const bend = track.curvatureAt(s)
    if (Math.abs(bend) < 0.0016 || site.indoors(s, 25) || site.nearGap(s, 40)) continue
    // The outside of a right-hand bend is the left barrier.
    const matrix = roadMatrix(s, -Math.sign(bend) * (EDGE + 0.4), 2.05)
    placements.push({ s, matrix: bend < 0 ? matrix.multiply(FLIP) : matrix })
  }
  site.copies(m.build(), site.surfaces.structure, placements, 260, 20)
}

/** Steel kickers in one lane, and the snapped, tilted deck before the gap. */
function rampBody(m: Modeler, { from, length, x, height, ...ramp }: Ramp): void {
  const halfWidth = Math.min(ramp.halfWidth, EDGE - 0.02)
  const lip = [-1, 1].map((side) => roadPoint(from + length, x + side * halfWidth, height))
  const foot = [-1, 1].map((side) => roadPoint(from, x + side * halfWidth, 0.01))
  const base = [-1, 1].map((side) => roadPoint(from + length, x + side * halfWidth, -0.4))
  m.paint(DARK_STEEL, 0.55, 0.65).face([foot[0], foot[1], lip[1], lip[0]])
  m.face([foot[1], base[1], lip[1]])
  m.face([foot[0], lip[0], base[0]])
  m.paint(DARK_STEEL, 0.7, 0.4).face([base[1], base[0], lip[0], lip[1]])
  // Lit edges so the ramp reads from far away.
  m.paint(AMBER, 0.5, 0, 2)
  for (const side of [0, 1]) m.tube([foot[side], lip[side]], 0.09, 6)
  m.tube([lip[0], lip[1]], 0.09, 6)
}

/** Where the road was torn off: rubble and bent bars. `away` is 1 when the gap is ahead of this edge. */
function brokenEdge(m: Modeler, s: number, away: 1 | -1, lift: number, rng: Rng): void {
  const outline = [
    v(EDGE + 0.6, -0.1, 0), v(EDGE + 0.6, -0.5, 0), v(EDGE - 1.6, -0.95, 0), v(EDGE - 3, -2.6, 0),
    v(-EDGE + 3, -2.6, 0), v(-EDGE + 1.6, -0.95, 0), v(-EDGE - 0.6, -0.5, 0), v(-EDGE - 0.6, -0.1, 0),
  ]
  m.at(roadMatrix(s, 0, 0), () => {
    // Close the end of the girder.
    m.paint(CONCRETE, 0.95, 0).face(away === 1 ? [...outline].reverse() : outline)
    for (let i = 0; i < 26; i += 1) {
      const x = rng.range(-EDGE, EDGE)
      const depth = rng.range(0.5, 2.6)
      const h = rng.range(-2.3, -0.35) + (rng.chance(0.4) ? lift : 0)
      m.place([x, h, -away * depth * 0.4], [rng.range(-0.5, 0.5), rng.range(-0.6, 0.6), rng.range(-0.4, 0.4)], () =>
        m.box(rng.range(0.7, 2.6), rng.range(0.25, 0.8), depth))
    }
    m.paint(RED, 0.7, 0.6)
    for (let i = 0; i < 30; i += 1) {
      const x = rng.range(-EDGE, EDGE)
      const h = rng.range(-1.6, -0.2) + lift * 0.7
      const long = rng.range(0.9, 2.8)
      const droop = rng.range(-1.4, 0.2)
      m.tube([v(x, h, 0), v(x + rng.range(-0.2, 0.2), h, -away * long * 0.5), v(x + rng.range(-0.4, 0.4), h + droop, -away * long)], 0.028, 4)
    }
  })
}

export function buildRoadside(site: Site, street: Tone): void {
  const { gaps, ramps } = site.track.course
  lamps(site, street)
  railPosts(site)
  piers(site)
  chevrons(site)
  for (const ramp of ramps) site.piece((m) => rampBody(m, ramp), { cast: true })
  const rng = new Rng(77)
  for (const { from, to } of gaps) {
    site.piece((m) => {
      brokenEdge(m, from, 1, 2.6, rng)
      brokenEdge(m, to, -1, 0, rng)
    })
  }
}
