import * as THREE from 'three'
import { clamp01, lerp, smoothstep } from '../sim/math'

/**
 * One set of light and air for the whole world. Every material reads the same numbers,
 * so the bikes, the towers, the clouds and the sky always agree about the time of day.
 */

export interface Mood {
  /** Direction towards the key light: compass angle and height, in radians. */
  azimuth: number
  elevation: number
  key: string
  keyPower: number
  zenith: string
  mid: string
  horizon: string
  /** Horizon colour on the side facing the light. */
  glow: string
  glowPower: number
  cloudLit: string
  cloudShade: string
  fog: number
  /** Strength of light bounced from the sky. */
  ambient: number
  exposure: number
  storm: number
  night: number
  wet: number
}

export type MoodId = 'golden' | 'storm' | 'night'

export const MOODS: Record<MoodId, Mood> = {
  golden: {
    azimuth: 0.62, elevation: 0.17, key: '#ffb071', keyPower: 5.2,
    zenith: '#2c4f86', mid: '#b98a9c', horizon: '#eba583', glow: '#ffc27a', glowPower: 1.5,
    cloudLit: '#ffd7ae', cloudShade: '#8a6f97', fog: 0.00115, ambient: 0.85, exposure: 0.92,
    storm: 0, night: 0, wet: 0.16,
  },
  storm: {
    azimuth: 0.2, elevation: 1.1, key: '#a9bccd', keyPower: 0.75,
    zenith: '#1d2630', mid: '#2d3944', horizon: '#4a5863', glow: '#56656f', glowPower: 1,
    cloudLit: '#5c6a76', cloudShade: '#27313b', fog: 0.0092, ambient: 0.75, exposure: 1.12,
    storm: 1, night: 0.55, wet: 1,
  },
  night: {
    azimuth: 0.98, elevation: 0.4, key: '#a9c4ff', keyPower: 1.7,
    zenith: '#04060f', mid: '#0b1430', horizon: '#22305c', glow: '#4d6096', glowPower: 1.15,
    cloudLit: '#6d83bd', cloudShade: '#131a35', fog: 0.0011, ambient: 0.62, exposure: 1.18,
    storm: 0, night: 1, wet: 0.62,
  },
}

/** World height of the cloud tops. The road dives below this in the storm. */
export const CLOUD_TOP = -34

const color = (hex: string) => new THREE.Color(hex)

export const air = {
  uTime: { value: 0 },
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
  uKeyColor: { value: color('#ffffff') },
  uZenith: { value: color('#000000') },
  uMid: { value: color('#000000') },
  uHorizon: { value: color('#000000') },
  uGlow: { value: color('#000000') },
  uCloudLit: { value: color('#000000') },
  uCloudShade: { value: color('#000000') },
  uFog: { value: 0.001 },
  uStorm: { value: 0 },
  uNight: { value: 0 },
  uWet: { value: 0 },
  uFlash: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
}

export const AIR_UNIFORMS = /* glsl */ `
uniform float uTime;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uFog;
uniform float uStorm;
uniform float uNight;
uniform float uWet;
uniform float uFlash;
uniform sampler2D uNoise;
#define CLOUD_TOP ${CLOUD_TOP.toFixed(1)}
`

export const AIR_FUNCTIONS = /* glsl */ `
vec3 skyGradient(vec3 dir) {
  vec2 flatDir = normalize(dir.xz + vec2(1e-5));
  vec2 flatKey = normalize(uKeyDir.xz + vec2(1e-5));
  float facing = dot(flatDir, flatKey) * 0.5 + 0.5;
  vec3 low = mix(uHorizon, uGlow, pow(facing, 5.0));
  vec3 c = mix(low, uMid, smoothstep(0.0, 0.30, dir.y));
  c = mix(c, uZenith, smoothstep(0.08, 0.72, dir.y));
  return c + uFlash * vec3(0.55, 0.62, 0.8);
}
vec3 airAlong(vec3 dir) {
  float toKey = max(dot(dir, uKeyDir), 0.0);
  vec3 c = skyGradient(vec3(dir.x, abs(dir.y) * 0.35, dir.z));
  return c + uKeyColor * pow(toKey, 10.0) * 0.05;
}
vec3 throughAir(vec3 surface, vec3 world, vec3 eye) {
  vec3 ray = world - eye;
  float dist = length(ray);
  vec3 dir = ray / max(dist, 0.001);
  float haze = 1.0 - exp(-pow(dist * uFog, 1.25));
  // Everything sinks softly into the cloud deck.
  float wisps = texture2D(uNoise, world.xz * 0.006 + uTime * 0.002).a;
  float sink = smoothstep(CLOUD_TOP + 5.0 + wisps * 18.0, CLOUD_TOP - 7.0, world.y);
  vec3 deck = mix(uCloudShade, uCloudLit, 0.55);
  vec3 c = mix(surface, deck, sink * smoothstep(20.0, 90.0, dist) * (1.0 - uStorm));
  return mix(c, airAlong(dir), haze);
}
`

/**
 * Adds the shared air to a built-in Three.js material. `extend` can patch the shader further.
 * `key` must be unique for each different `extend`, because Three.js reuses compiled shaders by key.
 */
export function withAir<T extends THREE.Material>(
  material: T,
  key = 'air',
  extend?: (shader: THREE.WebGLProgramParametersWithUniforms) => void,
): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, air)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', /* glsl */ `
        #include <project_vertex>
        vec4 airWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          airWorld = instanceMatrix * airWorld;
        #endif
        vWorld = (modelMatrix * airWorld).xyz;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${AIR_UNIFORMS}\n${AIR_FUNCTIONS}`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vWorld, cameraPosition);')
    extend?.(shader)
  }
  material.customProgramCacheKey = () => key
  return material
}

export function keyDirection(mood: Mood, out: THREE.Vector3): THREE.Vector3 {
  const flat = Math.cos(mood.elevation)
  return out.set(Math.sin(mood.azimuth) * flat, Math.sin(mood.elevation), -Math.cos(mood.azimuth) * flat)
}

const scratchA = new THREE.Vector3()
const scratchB = new THREE.Vector3()
const tint = new THREE.Color()

/** What the lights in the scene should be doing right now. */
export interface LightState {
  keyPower: number
  ambient: number
  exposure: number
}

/** Blends two moods into the shared uniforms. */
export function setMood(from: Mood, to: Mood, t: number): LightState {
  const blend = (target: THREE.Color, a: string, b: string, scale = 1) =>
    target.set(a).lerp(tint.set(b), t).multiplyScalar(scale)
  const mix = (key: 'keyPower' | 'glowPower' | 'fog' | 'ambient' | 'exposure' | 'storm' | 'night' | 'wet') =>
    lerp(from[key], to[key], t)
  air.uKeyDir.value
    .copy(keyDirection(from, scratchA))
    .lerp(keyDirection(to, scratchB), smoothstep(0.35, 0.65, t))
    .normalize()
  blend(air.uKeyColor.value, from.key, to.key, mix('keyPower'))
  blend(air.uZenith.value, from.zenith, to.zenith)
  blend(air.uMid.value, from.mid, to.mid)
  blend(air.uHorizon.value, from.horizon, to.horizon)
  blend(air.uGlow.value, from.glow, to.glow, mix('glowPower'))
  blend(air.uCloudLit.value, from.cloudLit, to.cloudLit)
  blend(air.uCloudShade.value, from.cloudShade, to.cloudShade)
  air.uFog.value = mix('fog')
  air.uStorm.value = mix('storm')
  air.uNight.value = mix('night')
  air.uWet.value = mix('wet')
  return { keyPower: mix('keyPower'), ambient: mix('ambient'), exposure: mix('exposure') }
}

interface MoodStop {
  s: number
  mood: MoodId
}

/** Where along the course each mood is fully in place. */
const MOOD_STOPS: readonly MoodStop[] = [
  { s: 0, mood: 'golden' },
  { s: 1980, mood: 'golden' },
  { s: 2330, mood: 'storm' },
  { s: 2960, mood: 'storm' },
  { s: 3240, mood: 'night' },
]

export interface MoodBlend {
  from: MoodId
  to: MoodId
  t: number
}

export function moodAt(s: number): MoodBlend {
  let index = 0
  while (index < MOOD_STOPS.length - 1 && s > MOOD_STOPS[index + 1].s) index += 1
  const a = MOOD_STOPS[index]
  const b = MOOD_STOPS[Math.min(index + 1, MOOD_STOPS.length - 1)]
  const t = a === b ? 0 : clamp01((s - a.s) / (b.s - a.s))
  return { from: a.mood, to: b.mood, t: smoothstep(0, 1, t) }
}
