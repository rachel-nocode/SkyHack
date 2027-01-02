import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'
import { ADD_LIGHT } from '../materials'
import { Cards, strip } from './cards'
import type { Tone } from './scenery'

/** Light caught in smoke and mist: a soft ball of it around anything that burns or shines. */

const VERTEX = /* glsl */ `
attribute vec4 aLamp;
attribute vec4 aTone;
varying vec2 vCard;
varying vec3 vTone;
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
void main() {
  vec3 toEye = cameraPosition - aLamp.xyz;
  float dist = length(toEye);
  float radius = aLamp.w;
  vec3 facing = toEye / max(dist, 0.001);
  vec3 side = normalize(vec3(facing.z, 0.0, -facing.x) + vec3(1e-4, 0.0, 0.0));
  // Stands a little in front of its lamp, so the walls behind it do not cut it in half.
  vec3 world = aLamp.xyz + facing * min(radius * 0.6, dist * 0.5) + (side * position.x + cross(facing, side) * position.y) * radius;
  vCard = position.xy;
  float flicker = 1.0 + aTone.w * (0.16 * sin(uTime * 9.0 + aLamp.x) + 0.12 * sin(uTime * 23.0 + aLamp.z));
  vTone = chill(aTone.rgb * flicker * smoothstep(radius * 0.4, radius * 1.6, dist) * exp(-hazeTo(aLamp.xyz, cameraPosition, dist) * 0.5), dist);
  gl_Position = projectionMatrix * (viewMatrix * vec4(world, 1.0));
}
`

const FRAGMENT = /* glsl */ `
varying vec2 vCard;
varying vec3 vTone;
void main() {
  float r = length(vCard);
  float ball = max(1.0 - r, 0.0);
  gl_FragColor = vec4(vTone * ball * ball * (0.35 + 0.65 * ball * ball), 1.0);
}
`

export const haloMaterial = (): THREE.Material =>
  new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, side: THREE.DoubleSide, ...ADD_LIGHT })

export class Halos extends Cards {
  constructor() {
    super(strip(1, -1), { aLamp: 4, aTone: 4 })
  }

  /** `flicker` is 1 for fire and 0 for a steady lamp. */
  shine(at: THREE.Vector3, radius: number, [r, g, b]: Tone, flicker = 0): void {
    this.add([at.x, at.y, at.z, radius], [r, g, b, flicker])
  }
}
