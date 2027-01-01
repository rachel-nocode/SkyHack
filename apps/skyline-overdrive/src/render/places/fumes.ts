import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'
import { ADD_LIGHT, COVER } from '../materials'
import { Cards, strip } from './cards'

/** Smoke and fire that stand still beside the road and move by themselves: plumes over chimneys, flares and burning vents. */

export interface Plume {
  /** Metres across where it comes out, and how high it climbs. */
  width: number
  height: number
  /** How many times wider it is by the time it fades. */
  spread?: number
  /** How far the wind has carried it by then, in metres. */
  drift?: number
  /** How thick the smoke is, or how bright the fire. */
  power?: number
}

/** Cards that stand upright and turn to face the camera. Tall ones bend with the wind. */
const VERTEX = /* glsl */ `
attribute vec4 aMouth;
attribute vec4 aShape;
attribute vec2 aLook;
varying vec2 vCard;
varying vec2 vRoll;
varying vec2 vLook;
varying vec2 vSun;
varying vec3 vWorld;
uniform vec3 uKeyDir;
void main() {
  float up = position.y;
  vec3 toEye = cameraPosition - aMouth.xyz;
  vec3 side = normalize(vec3(toEye.z, 0.0, -toEye.x) + vec3(1e-4, 0.0, 0.0));
  float reach = aShape.x * 0.5 * (1.0 + (aShape.z - 1.0) * pow(up, 0.8));
  vWorld = aMouth.xyz + side * position.x * reach + vec3(0.86, 0.0, 0.51) * aShape.w * pow(up, 1.6);
  vWorld.y += up * aShape.y;
  vCard = vec2(position.x, up);
  // One tile of noise is a bit wider than the plume, whatever its size.
  vRoll = vec2(position.x * reach, up * aShape.y) / (aShape.x * (0.8 + aShape.z * 0.5));
  // Nothing may fill the lens on the way past.
  vLook = vec2(aLook.x, aLook.y * smoothstep(1.5, 9.0, length(vWorld - cameraPosition)));
  vSun = normalize(vec2(dot(uKeyDir, side), uKeyDir.y + 0.15) + vec2(1e-4));
  gl_Position = projectionMatrix * (viewMatrix * vec4(vWorld, 1.0));
}
`

const HEADER = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
varying vec2 vCard;
varying vec2 vRoll;
varying vec2 vLook;
varying vec2 vSun;
varying vec3 vWorld;
`

const SMOKE = /* glsl */ `
${HEADER}
float billows(vec2 at) {
  float climb = uTime * 0.035;
  return texture2D(uNoise, at * 0.42 + vec2(0.0, -climb) + vLook.x * 7.3).g * 0.62
    + texture2D(uNoise, at * 0.9 + vec2(0.0, -climb * 1.7) + vLook.x * 3.1).a * 0.38;
}
void main() {
  float puff = billows(vRoll);
  float rim = 1.0 - abs(vCard.x);
  float body = smoothstep(0.1, 0.62, rim * 1.3 + (puff - 0.6) * 1.3);
  float thin = smoothstep(0.0, 0.03, vCard.y) * (1.0 - smoothstep(0.3, 1.0, vCard.y + (0.5 - puff) * 0.3));
  float cover = body * thin * vLook.y;
  if (cover < 0.004) discard;
  // Each billow is bright on the side that faces the light.
  float facing = clamp(0.5 + (puff - billows(vRoll + vSun * 0.09)) * 2.2 + vCard.x * vSun.x * 0.3, 0.0, 1.0);
  vec3 c = mix(uCloudShade, uCloudLit, facing) * 1.15 + uKeyColor * 0.05 * facing * facing;
  c += uCloudBase * exp(-vCard.y * 5.0) * (0.25 + puff * 0.6) * uNight;
  gl_FragColor = vec4(throughAir(c, vWorld, cameraPosition), cover);
}
`

const FIRE = /* glsl */ `
${HEADER}
void main() {
  float up = clamp(vCard.y, 0.0, 1.0);
  float climb = uTime * 0.75;
  float lick = textureLod(uNoise, vec2(vCard.x * 0.22 + vLook.x * 5.1, up * 0.32 - climb), 0.0).g;
  float fork = textureLod(uNoise, vec2(vCard.x * 0.6 + vLook.x * 2.3, up * 0.8 - climb * 1.7), 0.0).r;
  float sway = (lick - 0.5) * 0.9 * up;
  float wide = mix(0.42, 0.62, smoothstep(0.0, 0.25, up)) * (1.0 - pow(up, 1.6)) + (fork - 0.5) * 0.35 * up;
  float from = abs(vCard.x + sway);
  float shape = smoothstep(wide, wide * 0.25, from) * (1.0 - smoothstep(0.45 + lick * 0.5, 1.0, up)) * smoothstep(0.0, 0.03, up);
  float core = smoothstep(wide * 0.75, 0.0, from) * (1.0 - smoothstep(0.1, 0.75, up));
  vec3 hot = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.5, 0.12), shape * (0.4 + fork * 0.6)) * shape * 3.4 + vec3(1.0, 0.74, 0.36) * core * 3.6;
  float dist = length(vWorld - cameraPosition);
  gl_FragColor = vec4(chill(hot * vLook.y * exp(-hazeTo(vWorld, cameraPosition, dist) * 0.5), dist), 1.0);
}
`

const material = (fragmentShader: string, blending: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: air, side: THREE.DoubleSide, ...blending })

export const smokeMaterial = (): THREE.Material => material(SMOKE, COVER)
export const fireMaterial = (): THREE.Material => material(FIRE, ADD_LIGHT)

/** One kind of plume along a whole road. */
export class Plumes extends Cards {
  constructor() {
    super(strip(8), { aMouth: 4, aShape: 4, aLook: 2 })
  }

  /** `at` is the middle of the mouth, in the world. */
  rise(at: THREE.Vector3, { width, height, spread = 3, drift = 0, power = 1 }: Plume): void {
    const dice = (this.count * 0.618) % 1
    // The card is wider than the plume, so its edges have room to billow.
    this.add([at.x, at.y, at.z, dice], [width * 1.6, height, spread, drift], [dice, power])
  }
}
