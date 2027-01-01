import * as THREE from 'three'
import { AIR_UNIFORMS, air } from './atmosphere'
import { COVER } from './materials'

/**
 * What the game needs to know about the bike sculpted in `art/bike.py`, in metres. It stands at the
 * origin facing -Z. The sculptor and the riders both work to these measurements.
 */

export const FRONT_AXLE = new THREE.Vector3(0, 0.3, -0.71)
export const REAR_AXLE = new THREE.Vector3(0, 0.318, 0.7)
export const STEER_TOP = new THREE.Vector3(0, 0.94, -0.4)
/** The line the front end turns around. */
export const STEER_AXIS = STEER_TOP.clone().sub(FRONT_AXLE).normalize()

/** Middle of the right handlebar grip, and which way the bar runs, outwards. */
export const GRIP = new THREE.Vector3(0.345, 0.9272, -0.3456)
export const BAR = new THREE.Vector3(0.12, -0.0126, 0.0422).normalize()
/** Middle of the right foot peg, a round bar this thick. */
export const PEG = new THREE.Vector3(0.222, 0.4, 0.34)
export const PEG_RADIUS = 0.0115
/** Where the headlight shines from. */
export const LAMP = new THREE.Vector3(0, 0.8, -0.9)
/** Ends of the two exhausts, where flames come from. */
export const EXHAUSTS = [new THREE.Vector3(0.085, 0.8, 1.034), new THREE.Vector3(-0.085, 0.8, 1.034)] as const

/** The palette every sculpted vehicle is painted with. The rubber, the steel and the lights are always the same. */
export function vehicleColors(paint: string, accent: string, second = '#c08a3a'): string[] {
  return [paint, accent, '#101215', '#a9b0b6', second, '#ff2414', '#fff3dc', '#ff7a22']
}

/** How much of each circle the ten spokes cover, from the hub out to the rim. */
const SMEAR = /* glsl */ `
varying vec2 vSpot;
uniform float uTurn;
${AIR_UNIFORMS}
void main() {
  float r = length(vSpot);
  float cover = clamp(0.034 / r, 0.0, 0.9);
  float angle = atan(vSpot.y, vSpot.x);
  // Spinning metal catches the light in two soft wedges, like a music disc.
  float wedge = pow(abs(cos(angle - 0.9)), 10.0);
  float flicker = 0.85 + 0.15 * sin(angle * 5.0 + uTurn);
  vec3 light = uHorizon * 0.10 + uKeyColor * 0.012;
  gl_FragColor = vec4(light * (0.25 + wedge * 1.6) * flicker, cover * flicker);
}
`

/** What spokes turn into at speed: a see-through disc, `radius` wide. Shared by every wheel. */
export function createSmear(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const disc = new THREE.RingGeometry(0.045, 0.205, 40, 1).rotateY(Math.PI / 2)
  const material = new THREE.ShaderMaterial({
    ...COVER, side: THREE.DoubleSide, uniforms: { ...air, uTurn: { value: 0 } }, fragmentShader: SMEAR,
    vertexShader: /* glsl */ `
      varying vec2 vSpot;
      void main() {
        vSpot = position.zy;
        gl_Position = projectionMatrix * (modelViewMatrix * vec4(position, 1.0));
      }
    `,
  })
  return new THREE.Mesh(disc, material)
}
