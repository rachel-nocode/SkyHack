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
  /** Colours the clouds take from the sun or moon, from the open sky, and from whatever lies below them. */
  cloudLit: string
  cloudShade: string
  cloudBase: string
  fog: number
  /** Metres after which nothing is left to see but haze. */
  sight: number
  /** Strength of light bounced from the sky. */
  ambient: number
  exposure: number
  storm: number
  night: number
  wet: number
  /** How much of the sun, the moon and the stars is hidden, from 0 to 1. */
  veil: number
  /** Which painted clouds go with it. */
  clouds: CloudSheet
}

/** The painted skies. More than one mood can share the same clouds, lit in another way. */
export type CloudSheet = 'golden' | 'storm' | 'night'
export type MoodId = 'golden' | 'storm' | 'night' | 'forge' | 'neon' | 'early' | 'dawn'

/** Nothing is ever drawn further away than this, in metres. */
export const FURTHEST = 4200

export const MOODS: Record<MoodId, Mood> = {
  golden: {
    azimuth: 0.62, elevation: 0.17, key: '#ffa766', keyPower: 6,
    zenith: '#1f3f85', mid: '#c27693', horizon: '#dd8a74', glow: '#ffb565', glowPower: 1.45,
    cloudLit: '#ffb878', cloudShade: '#5f6fa6', cloudBase: '#a8604f', fog: 0.00086, sight: FURTHEST, ambient: 1.5, exposure: 0.98,
    storm: 0, night: 0, wet: 0.16, veil: 0, clouds: 'golden',
  },
  storm: {
    azimuth: 0.7, elevation: 1.1, key: '#b4c7d6', keyPower: 1,
    zenith: '#36444f', mid: '#4d5e6a', horizon: '#5c6d78', glow: '#93b0ab', glowPower: 1,
    cloudLit: '#b4c2ca', cloudShade: '#46566b', cloudBase: '#b5dccf', fog: 0.0085, sight: 1000, ambient: 1.15, exposure: 1.05,
    storm: 1, night: 0.55, wet: 1, veil: 1, clouds: 'storm',
  },
  night: {
    azimuth: 0.98, elevation: 0.4, key: '#a9c4ff', keyPower: 2,
    zenith: '#050817', mid: '#101c42', horizon: '#2a3b70', glow: '#5a70ab', glowPower: 1.15,
    cloudLit: '#7b92cc', cloudShade: '#151d3c', cloudBase: '#4a2b52', fog: 0.00095, sight: FURTHEST, ambient: 0.8, exposure: 1.2,
    storm: 0, night: 1, wet: 0.62, veil: 0, clouds: 'night',
  },
  /** Smoke from horizon to horizon, lit from below by the furnaces. */
  forge: {
    azimuth: -0.7, elevation: 0.24, key: '#ff9a5c', keyPower: 2.2,
    zenith: '#120d0f', mid: '#3b1f1c', horizon: '#8a3b22', glow: '#ff8a3c', glowPower: 1.2,
    cloudLit: '#7d5548', cloudShade: '#2b2226', cloudBase: '#ff6d2c', fog: 0.0024, sight: 2600, ambient: 1.1, exposure: 1.12,
    storm: 0, night: 0.9, wet: 0.34, veil: 1, clouds: 'storm',
  },
  /** Mist between the houses, in the colours of the signs. It has only just stopped raining. */
  neon: {
    azimuth: 0.98, elevation: 0.5, key: '#a99bff', keyPower: 1.5,
    zenith: '#080614', mid: '#1f1440', horizon: '#48205f', glow: '#b53d8c', glowPower: 1,
    cloudLit: '#7a5cb0', cloudShade: '#1a1236', cloudBase: '#b03579', fog: 0.0036, sight: 1400, ambient: 0.9, exposure: 1.15,
    storm: 0, night: 1, wet: 0.74, veil: 0.6, clouds: 'night',
  },
  /** The hour before sunrise. The first light is a thin line under the stars. */
  early: {
    azimuth: 0.98, elevation: 0.4, key: '#a9bcff', keyPower: 1.7,
    zenith: '#071133', mid: '#22336f', horizon: '#6c5a8e', glow: '#ff9d62', glowPower: 1.15,
    cloudLit: '#8f9bd6', cloudShade: '#222c5c', cloudBase: '#8a4f72', fog: 0.00085, sight: FURTHEST, ambient: 0.95, exposure: 1.2,
    storm: 0, night: 0.9, wet: 0.4, veil: 0.35, clouds: 'night',
  },
  /** Sunrise over the clouds: pink and gold down low, clear blue already overhead. */
  dawn: {
    azimuth: 0.62, elevation: 0.17, key: '#ffc48a', keyPower: 6,
    zenith: '#2f69bd', mid: '#b995c8', horizon: '#ee8f86', glow: '#ffc476', glowPower: 1.25,
    cloudLit: '#ffd2ae', cloudShade: '#7488c8', cloudBase: '#d97f7c', fog: 0.0005, sight: FURTHEST, ambient: 1.6, exposure: 0.98,
    storm: 0, night: 0, wet: 0.2, veil: 0, clouds: 'golden',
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
  uCloudBase: { value: color('#000000') },
  uFog: { value: 0.001 },
  uSight: { value: FURTHEST },
  uStorm: { value: 0 },
  uNight: { value: 0 },
  uWet: { value: 0 },
  uVeil: { value: 0 },
  /** 1 in the middle of a cloud, where the sky is as grey as everything else. */
  uMist: { value: 0 },
  uFlash: { value: 0 },
  /** Which way the last bolt of lightning struck. */
  uStrike: { value: new THREE.Vector3(0, 0, -1) },
  /** Metres the camera travels while the shutter is open. Drives the streaks in the lens. */
  uRush: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  /** The clouds of the mood that is ending and the one that is coming, and how far along the change is. */
  uClouds: { value: null as THREE.Texture | null },
  uCloudsNext: { value: null as THREE.Texture | null },
  uCloudTurn: { value: 0 },
  /** The lamps around the player, along the street or under the roof of the hall: world position, and brightness in w. */
  uLamps: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uLampTone: { value: new THREE.Color() },
  /** The player's headlight in the same way, and where it points. */
  uBeam: { value: new THREE.Vector4() },
  uBeamDir: { value: new THREE.Vector3(0, 0, -1) },
  /** 1 while the player is under the roof of the hall. */
  uRoof: { value: 0 },
  /** The light that fills that hall, and in w how much more of it comes from above than from below. */
  uRoofGlow: { value: new THREE.Vector4(1, 1, 1, 0) },
  /** 1 while everything that shines mirrors the real hall around the player, so nothing has to be made up. */
  uInside: { value: 0 },
  /** How many metres around the camera overdrive has turned to cold steel. */
  uChill: { value: 0 },
  /** How wide one pixel is, one metre from the camera. Lines thinner than about three pixels break up into dots. */
  uPixel: { value: 0.003 },
}

/** How much artificial light matters, from 0 in the sun to 1 at night. `storm` is how dark a storm counts as. */
export const darkness = (storm = 1) => Math.max(air.uNight.value, air.uStorm.value * storm)

/** Overdrive reaches the sky once this many metres have turned to steel. */
export const SKY_AWAY = 900

/** The light and the air, and what overdrive does to every finished colour of the world, `away` metres from the camera. */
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
uniform vec3 uCloudBase;
uniform float uFog;
uniform float uSight;
uniform float uStorm;
uniform float uNight;
uniform float uWet;
uniform float uVeil;
uniform float uMist;
uniform float uFlash;
uniform vec3 uStrike;
uniform float uRush;
uniform sampler2D uNoise;
uniform vec4 uLamps[4];
uniform vec3 uLampTone;
uniform vec4 uBeam;
uniform vec3 uBeamDir;
uniform float uRoof;
uniform vec4 uRoofGlow;
uniform float uInside;
uniform float uChill;
uniform float uPixel;
#define CLOUD_TOP ${CLOUD_TOP.toFixed(1)}
#define SKY_AWAY ${SKY_AWAY.toFixed(1)}
vec3 chill(vec3 c, float away) {
  float cold = clamp((uChill - away) / (uChill * 0.14 + 1.0), 0.0, 1.0);
  float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // The front of the wave shines as it runs over everything. Far away it shines less, or the whole sky would flash.
  float front = cold * (1.0 - cold) * mix(4.0, 0.6, smoothstep(0.3, 1.0, away / SKY_AWAY));
  return mix(c, light * vec3(0.44, 0.80, 1.34), cold * 0.92) + vec3(0.5, 1.3, 2.6) * front * light;
}
`

export const AIR_FUNCTIONS = /* glsl */ `
/** How far a point streaks across the lens as the camera rushes past. Goes in the alpha channel. */
float streak(vec3 world, vec3 eye) { return uRush / max(length(world - eye), 1.0); }

/**
 * How much of a pattern on the road should run together here: 1 right in front of the camera at full speed. Anything
 * big and bright would flash there many times a second, which can harm some people.
 */
float racing(vec3 world, vec3 eye) { return (1.0 - smoothstep(8.0, 30.0, length(world - eye))) * clamp(uRush * 1.3, 0.0, 1.0); }

/**
 * Low sun behind far towers throws long parallel bands of shade across the road. The towers are far
 * away, so the edges are metres wide. Anything crisper reads as a black line.
 */
float keyShade(vec3 world) {
  float day = (1.0 - uStorm) * (1.0 - smoothstep(0.0, 0.4, uNight)) * (1.0 - uInside);
  vec2 flatKey = normalize(uKeyDir.xz + vec2(1e-5));
  float across = dot(world.xz, vec2(-flatKey.y, flatKey.x));
  float wall = texture2D(uNoise, vec2(across * 0.0031, 0.23)).a;
  float gaps = texture2D(uNoise, vec2(across * 0.013, 0.61)).a;
  float open = smoothstep(0.34, 0.52, wall * 0.8 + gaps * 0.2);
  return mix(1.0, 0.14 + 0.86 * open, day);
}

vec3 skyGradient(vec3 dir) {
  vec2 flatDir = normalize(dir.xz + vec2(1e-5));
  vec2 flatKey = normalize(uKeyDir.xz + vec2(1e-5));
  float facing = max(dot(flatDir, flatKey) * 0.5 + 0.5, 0.0);
  vec3 low = mix(uHorizon, uGlow, pow(facing, 5.0));
  vec3 c = mix(low, uMid, smoothstep(0.0, 0.30, dir.y));
  c = mix(c, uZenith, smoothstep(0.08, 0.72, dir.y));
  return c + uFlash * vec3(0.55, 0.62, 0.8);
}
vec3 airAlong(vec3 dir) {
  float toKey = max(dot(dir, uKeyDir), 0.0);
  vec3 c = skyGradient(vec3(dir.x, abs(dir.y) * 0.35, dir.z));
  // Rain hangs in curtains, some of them thicker than others.
  float curtain = textureLod(uNoise, normalize(dir.xz + vec2(1e-5)) * 0.34 + vec2(uTime * 0.0016, dir.y * 0.1), 0.0).a;
  c *= 1.0 + (curtain - 0.55) * 0.75 * uStorm;
  // Under the storm the light comes in low from the side, and towers vanish upwards into the dark.
  c = mix(c, uCloudShade * (0.35 + curtain * 0.8), smoothstep(0.03, 0.26, dir.y) * uStorm);
  return c + uKeyColor * pow(toKey, 10.0) * 0.05;
}
/** Haze lies in a layer: thick by the clouds, thin up where the towers end. This is the average between two heights. */
float thickness(float from, float to) {
  float a = clamp(from / 75.0, -0.6, 5.0);
  float b = clamp(to / 75.0, -0.6, 5.0);
  float span = b - a;
  return abs(span) < 0.02 ? exp(-a) : (exp(-a) - exp(-b)) / span;
}
/** How much haze lies between the eye and a point. */
float hazeTo(vec3 world, vec3 eye, float dist) { return pow(dist * uFog * mix(thickness(eye.y, world.y), 1.0, uStorm), 1.25); }
/** Lights carry much further through haze than walls do. This is what is left of one that the haze on its wall does not show. */
float gleam(float haze, float dist) { return (exp(-haze * 0.28) - exp(-haze)) * smoothstep(uSight, uSight * 0.75, dist); }
vec3 hazed(vec3 surface, vec3 world, vec3 eye) {
  vec3 ray = world - eye;
  float dist = length(ray);
  vec3 dir = ray / max(dist, 0.001);
  float haze = 1.0 - exp(-hazeTo(world, eye, dist));
  // Everything sinks softly into the cloud deck.
  float wisps = texture2D(uNoise, world.xz * 0.006 + uTime * 0.002).a;
  float sink = smoothstep(CLOUD_TOP + 5.0 + wisps * 18.0, CLOUD_TOP - 7.0, world.y);
  vec3 deck = mix(uCloudShade, uCloudLit, 0.55);
  vec3 c = mix(surface, deck, sink * smoothstep(20.0, 90.0, dist) * (1.0 - uStorm));
  return mix(c, airAlong(dir), haze);
}
/** The same for everything but the riders, the smoke and the sparks: overdrive leaves those their colours. */
vec3 throughAir(vec3 surface, vec3 world, vec3 eye) { return chill(hazed(surface, world, eye), length(world - eye)); }
`

/** Light from the lamps and from the player's headlight on anything that is not the road itself. */
const LAMP_LIGHT = /* glsl */ `
#include <lights_fragment_end>
if (uLamps[0].w + uLamps[1].w + uLamps[2].w + uLamps[3].w + uBeam.w > 0.0) {
  vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
  vec3 toEye = normalize(cameraPosition - vWorld);
  for (int i = 0; i < 4; i++) {
    vec3 toLamp = uLamps[i].xyz - vWorld;
    float reach = dot(toLamp, toLamp);
    toLamp /= sqrt(reach);
    float cone = pow(clamp(toLamp.y, 0.0, 1.0), 2.5);
    vec3 beam = uLampTone * uLamps[i].w * cone / (reach + 6.0);
    float shine = pow(max(dot(worldNormal, normalize(toLamp + toEye)), 0.0), mix(160.0, 6.0, material.roughness));
    reflectedLight.directDiffuse += beam * max(dot(worldNormal, toLamp) * 0.85 + 0.15, 0.0) * material.diffuseColor * RECIPROCAL_PI;
    reflectedLight.directSpecular += beam * shine * mix(1.4, 0.05, material.roughness) * material.specularColor;
  }
  vec3 toBeam = uBeam.xyz - vWorld;
  float away = max(length(toBeam), 0.01);
  toBeam /= away;
  // Nothing this close to the lamp: that would be the rider's own arm.
  float lit = smoothstep(0.84, 0.985, dot(-toBeam, uBeamDir)) * smoothstep(2.5, 7.0, away);
  reflectedLight.directDiffuse += vec3(1.0, 0.94, 0.84) * uBeam.w * lit / (away * away + 60.0) * max(dot(worldNormal, toBeam), 0.0) * material.diffuseColor * RECIPROCAL_PI;
}
`

/** The stock lighting step, with the long tower shadows added to the key light. */
const LIGHTS_WITH_SHADE = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color *= keyShade(vWorld);',
)

export interface AirOptions {
  /** Must be unique for each different `extend`, because Three.js reuses compiled shaders by key. */
  key?: string
  /** 1 for things fixed to the world, 0 for things that ride along with the camera. */
  motion?: number
  /** Set false for surfaces that work out their own lamp light. */
  lamps?: boolean
  /** GLSL that dims the key light in nooks too small for the shadow map. */
  nook?: string
  /** Patches the shader further. */
  extend?: (shader: THREE.WebGLProgramParametersWithUniforms) => void
}

/**
 * Streak amount for things that ride along with the camera. Well below zero, so a pixel that is only
 * partly covered by a bike still counts as the bike and cannot smear into the road.
 */
export const HELD_SHARP = -4

/** Adds the shared air to a built-in Three.js material. */
export function withAir<T extends THREE.Material>(material: T, { key = 'air', motion = 1, lamps = true, nook, extend }: AirOptions = {}): T {
  material.onBeforeCompile = (shader) => {
    // Patches go in first, so the shared air ends up declared above them.
    extend?.(shader)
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
      .replace('#include <lights_fragment_begin>', nook ? LIGHTS_WITH_SHADE.replaceAll('keyShade(vWorld)', `keyShade(vWorld) * ${nook}`) : LIGHTS_WITH_SHADE)
      .replace('#include <lights_fragment_end>', lamps ? LAMP_LIGHT : '#include <lights_fragment_end>')
      .replace('#include <fog_fragment>', /* glsl */ `
        // A mirror-smooth surface can bounce back more sun than the picture can store, so it is capped.
        gl_FragColor.rgb = ${motion === 0 ? 'hazed' : 'throughAir'}(min(gl_FragColor.rgb, vec3(60.0)), vWorld, cameraPosition);
        gl_FragColor.a = ${motion === 0 ? HELD_SHARP.toFixed(1) : `streak(vWorld, cameraPosition) * ${motion.toFixed(3)}`};
      `)
  }
  material.customProgramCacheKey = () => `${key}-${motion}`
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
  const mix = (key: 'keyPower' | 'glowPower' | 'fog' | 'sight' | 'ambient' | 'exposure' | 'storm' | 'night' | 'wet' | 'veil') =>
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
  blend(air.uCloudBase.value, from.cloudBase, to.cloudBase)
  air.uFog.value = mix('fog')
  air.uSight.value = mix('sight')
  air.uStorm.value = mix('storm')
  air.uNight.value = mix('night')
  air.uWet.value = mix('wet')
  air.uVeil.value = mix('veil')
  return { keyPower: mix('keyPower'), ambient: mix('ambient'), exposure: mix('exposure') }
}

/** Where along a road a mood is fully in place. */
export interface MoodStop {
  s: number
  mood: MoodId
}

export interface MoodBlend {
  from: MoodId
  to: MoodId
  t: number
}

export function moodAt(stops: readonly MoodStop[], s: number): MoodBlend {
  let index = 0
  while (index < stops.length - 1 && s > stops[index + 1].s) index += 1
  const a = stops[index]
  const b = stops[Math.min(index + 1, stops.length - 1)]
  const t = a === b ? 0 : clamp01((s - a.s) / (b.s - a.s))
  return { from: a.mood, to: b.mood, t: smoothstep(0, 1, t) }
}
