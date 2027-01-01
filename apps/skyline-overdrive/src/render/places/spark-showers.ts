import * as THREE from 'three'
import type { Rng } from '../../sim/rng'
import { air, AIR_UNIFORMS } from '../atmosphere'
import { HASH } from '../glsl'
import { ADD_LIGHT } from '../materials'
import { Cards, strip } from './cards'

/** Sparks that never stop: they fly up from where molten metal lands, fall, and start again. */

const VERTEX = /* glsl */ `
attribute vec4 aFrom;
attribute vec4 aThrow;
varying vec2 vCard;
varying float vHeat;
${AIR_UNIFORMS}
${HASH}
void main() {
  float beat = uTime / aFrom.w + aThrow.w;
  float age = fract(beat);
  float seconds = age * aFrom.w;
  // Every trip goes a slightly different way.
  float dice = hash11(floor(beat) * 7.1 + aThrow.w * 91.0);
  vec3 push = aThrow.xyz * (0.7 + 0.6 * dice) + vec3(cos(dice * 40.0), 0.0, sin(dice * 40.0)) * 0.9;
  vec3 at = aFrom.xyz + push * seconds - vec3(0.0, 4.9 * seconds * seconds, 0.0);
  vec3 way = push - vec3(0.0, 9.8 * seconds, 0.0);
  vec3 toEye = cameraPosition - at;
  float dist = length(toEye);
  vec3 across = normalize(cross(way, toEye) + vec3(1e-5));
  // Never thinner than a few pixels. Far away it gets dimmer instead.
  float thick = max(0.028, dist * uPixel * 1.6);
  vCard = position.xy;
  vHeat = pow(1.0 - age, 1.4) * (0.028 / thick) * smoothstep(1.0, 4.0, dist);
  gl_Position = projectionMatrix * (viewMatrix * vec4(at + way * 0.035 * position.y + across * position.x * thick, 1.0));
}
`

const FRAGMENT = /* glsl */ `
varying vec2 vCard;
varying float vHeat;
void main() {
  // Where a spark is cut off at the edge of the picture, numbers can end up far outside those at its corners.
  vec2 card = clamp(vCard, -1.0, 1.0);
  float line = exp(-card.x * card.x * 4.0) * (1.0 - card.y * card.y);
  gl_FragColor = vec4(mix(vec3(1.0, 0.24, 0.04), vec3(1.0, 0.8, 0.46), vHeat) * line * vHeat * 9.0, 1.0);
}
`

export const showerMaterial = (): THREE.Material =>
  new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, side: THREE.DoubleSide, ...ADD_LIGHT })

export class SparkShowers extends Cards {
  constructor() {
    super(strip(1, -1), { aFrom: 4, aThrow: 4 })
  }

  /** `count` sparks thrown up around `push`, in metres a second. */
  spray(from: THREE.Vector3, push: THREE.Vector3, spread: number, count: number, rng: Rng): void {
    for (let i = 0; i < count; i += 1) {
      const turn = rng.next() * Math.PI * 2
      const wide = Math.sqrt(rng.next()) * spread
      const climb = push.y * rng.range(0.45, 1.25)
      this.add(
        [from.x, from.y, from.z, Math.max(0.35, (climb / 9.8) * rng.range(1.6, 2.5))],
        [push.x + Math.cos(turn) * wide, climb, push.z + Math.sin(turn) * wide, rng.next()],
      )
    }
  }
}
