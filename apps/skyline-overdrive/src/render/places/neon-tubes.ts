import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'
import { HASH } from '../glsl'
import { ADD_LIGHT } from '../materials'
import { Cards, strip } from './cards'
import type { Tone } from './scenery'

/** Glass tubes full of light: along roofs, around signs and over the road. */

/** The colours that neon signs come in. Walls, tubes and the wet road all take them from here. */
export const NEON = {
  pink: [1, 0.09, 0.42], cyan: [0.05, 0.66, 1], violet: [0.42, 0.16, 1], amber: [1, 0.47, 0.08], mint: [0.08, 1, 0.5], red: [1, 0.1, 0.08],
} as const satisfies Record<string, Tone>

export type NeonHue = keyof typeof NEON
export const HUES = Object.keys(NEON) as NeonHue[]

/** The same list for a shader. `pick` runs from 0 to 1. */
export const NEON_GLSL = /* glsl */ `
vec3 neon(float pick) {
  int i = int(floor(clamp(pick, 0.0, 0.999) * ${HUES.length.toFixed(1)}));
  return ${Object.values(NEON).slice(0, -1).map((tone, i) => `i == ${i} ? vec3(${tone.join(', ')}) :`).join(' ')} vec3(${NEON.red.join(', ')});
}
`

const VERTEX = /* glsl */ `
attribute vec4 aFrom;
attribute vec4 aTo;
attribute vec3 aTone;
attribute vec2 aBeat;
varying float vAcross;
varying float vAlong;
varying vec3 vTone;
varying vec2 vBeat;
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
void main() {
  vec3 way = aTo.xyz - aFrom.xyz;
  float metres = max(length(way), 0.001);
  way /= metres;
  float radius = aFrom.w;
  vec3 at = mix(aFrom.xyz, aTo.xyz, position.y) + way * (position.y * 2.0 - 1.0) * radius;
  vec3 toEye = cameraPosition - at;
  float dist = length(toEye);
  vec3 across = normalize(cross(way, toEye) + vec3(1e-5));
  // Never thinner than a few pixels. Far away it gets dimmer instead.
  float thick = max(radius * 2.0, dist * uPixel * 1.8);
  vAcross = position.x;
  vAlong = aTo.w + metres * position.y;
  vBeat = aBeat;
  vTone = chill(aTone * min(radius * 2.4 / thick, 1.0) * exp(-hazeTo(at, cameraPosition, dist) * 0.3), dist);
  gl_Position = projectionMatrix * (viewMatrix * vec4(at + across * position.x * thick, 1.0));
}
`

const FRAGMENT = /* glsl */ `
varying float vAcross;
varying float vAlong;
varying vec3 vTone;
varying vec2 vBeat;
uniform float uTime;
${HASH}
void main() {
  // Pulses that run along the tube, or a tube that is about to give up.
  float run = fract(vAlong / 24.0 - uTime * vBeat.x);
  float pulse = vBeat.x == 0.0 ? 1.0 : 0.35 + 1.5 * smoothstep(0.55, 0.95, run) * smoothstep(1.0, 0.97, run);
  float tick = floor(uTime * 14.0) * 0.37 + vBeat.y * 53.0;
  float alive = vBeat.y == 0.0 ? 1.0 : step(0.24, hash11(tick) * 0.6 + hash11(floor(uTime * 1.3 + vBeat.y * 9.0) + vBeat.y) * 0.5);
  float glass = exp(-vAcross * vAcross * 5.0);
  float core = exp(-vAcross * vAcross * 26.0);
  gl_FragColor = vec4((vTone * glass * 2.6 + (vTone * 0.6 + 0.25 * dot(vTone, vec3(0.34))) * core * 5.0) * pulse * alive, 1.0);
}
`

export const tubeMaterial = (): THREE.Material =>
  new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, side: THREE.DoubleSide, ...ADD_LIGHT })

export interface TubeStyle {
  radius?: number
  /** How bright it is. */
  power?: number
  /** Pulses that run along it, in lengths of 24 metres a second. */
  chase?: number
  /** Any number but 0 makes it flicker, each number in its own way. */
  flicker?: number
}

export class NeonTubes extends Cards {
  constructor() {
    super(strip(1), { aFrom: 4, aTo: 4, aTone: 3, aBeat: 2 })
  }

  /** A tube bent through all the points in turn. */
  bend(path: readonly THREE.Vector3[], tone: Tone, { radius = 0.07, power = 1, chase = 0, flicker = 0 }: TubeStyle = {}): void {
    let along = 0
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1]
      const to = path[i]
      this.add([from.x, from.y, from.z, radius], [to.x, to.y, to.z, along], tone.map((value) => value * power), [chase, flicker])
      along += from.distanceTo(to)
    }
  }
}
