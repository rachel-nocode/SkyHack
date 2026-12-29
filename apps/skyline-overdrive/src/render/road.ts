import * as THREE from 'three'
import { TAU } from '../sim/math'
import { BRIDGES, createFrame, frameAt, GAP, PAD_HALF_WIDTH, PAD_LENGTH, PADS, RAMPS, ROAD_HALF_WIDTH, TRACK_LENGTH, TUNNEL } from '../sim/track'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS, withAir } from './atmosphere'
import type { BakedTextures } from './bake'
import { ADD_LIGHT } from './materials'
import { eachChunk, roadPoint, sweep, type SweepPart } from './ribbon'

const EDGE = ROAD_HALF_WIDTH
/** Metres between street lamps. The road shader needs it too, to draw their light. */
export const LAMP_GAP = 45
export const FIRST_LAMP = 20
/** There are no street lamps on the bridge you cross at night. Its glowing cables light the road instead. */
export const NIGHT_BRIDGE = BRIDGES[1]
/** Palette slots used by the roadside structure material. */
export const STRUCTURE_COLORS = [
  '#a39c94', // 0 concrete
  '#24282f', // 1 dark steel
  '#8d959e', // 2 light steel
  '#f0a92b', // 3 warning amber
  '#c23a2c', // 4 signal red
  '#ffd9a0', // 5 warm lamp
  '#e9eef2', // 6 white paint
  '#59d0ff', // 7 cool lamp
] as const

/** Colour of the light strip on the barriers, by distance along the road. */
const STRIP_LIGHT = /* glsl */ `
vec3 stripLight(float s) {
  vec3 day = vec3(1.0, 0.46, 0.14);
  vec3 gale = vec3(1.0, 0.62, 0.2);
  vec3 dark = mix(vec3(0.10, 0.66, 1.0), vec3(1.0, 0.14, 0.40), smoothstep(3700.0, 4300.0, s));
  vec3 hue = mix(mix(day, gale, uStorm), dark, smoothstep(0.6, 1.0, uNight));
  float chase = smoothstep(0.55, 1.0, fract(s / 26.0 - uTime * 1.6));
  return hue * mix(0.8, 3.4, max(uNight, uStorm * 0.9)) * (0.55 + chase * 1.1);
}
`

function deckMaterial(textures: BakedTextures): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  return withAir(material, { key: 'deck', lamps: false, extend: (shader) => {
    shader.uniforms.uAsphalt = { value: textures.asphalt }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 across;\nvarying vec3 vAcross;\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcross = across;\nvRoad = vec2(uv.x - EDGE_X, uv.y);'.replace('EDGE_X', EDGE.toFixed(2)))
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        varying vec3 vAcross;
        varying vec2 vRoad;
        uniform sampler2D uAsphalt;
        float band(float x, float at, float reach, float soft) {
          return smoothstep(reach + soft, reach - soft, abs(x - at));
        }
        float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

        /** Black rubber left by hard braking: two lines that wander off together and fade at both ends. */
        float skids(vec2 at, vec2 soft) {
          float marks = 0.0;
          for (int i = 0; i < 2; i++) {
            float gap = i == 0 ? 71.0 : 113.0;
            float cell = floor(at.y / gap);
            float pick = dice(vec2(cell, float(i) + 3.0));
            float t = fract(at.y / gap) / (0.35 + pick * 0.6);
            float middle = (floor(pick * 40.0) - 20.0) * 0.32 + sin(t * 2.4 + pick * 20.0) * (0.5 + pick);
            float worn = smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.8, t);
            marks = max(marks, band(abs(at.x - middle), 0.72, 0.1, soft.x + 0.11) * worn);
          }
          return marks;
        }

        /** Arrows down the middle of each lane, long because riders see them from so low. */
        float arrows(vec2 at, vec2 soft) {
          float x = abs(mod(at.x + 7.2, 3.6) - 1.8);
          float y = mod(at.y, 240.0) - 120.0;
          float shaft = band(x, 0.0, 0.09, soft.x) * band(y, -1.2, 1.9, soft.y);
          float head = smoothstep(soft.x, -soft.x, x - (3.4 - y) * 0.17) * smoothstep(0.7 - soft.y, 0.7 + soft.y, y);
          return max(shaft, head) * step(abs(at.x), 7.2);
        }

        ${STRIP_LIGHT}
        vec4 roadTex;
        float roadPaint;
        float roadPool;
        float roadWorn;
        float roadRib;
        vec3 roadStud;
        vec2 roadTilt;
        vec3 deckUp;
        vec3 acrossRoad;
        vec3 alongRoad;

        /** 1 under the roof of the hall, 0 under the sky. */
        float roofed(float s) { return smoothstep(HALL_FROM - 2.0, HALL_FROM + 10.0, s) * smoothstep(HALL_TO + 2.0, HALL_TO - 10.0, s); }

        /** The three long lamps under that roof, mirrored in the road, and the warm light they give. */
        vec3 hallLights(vec3 toEye, vec3 albedo) {
          vec3 bounce = reflect(-toEye, normalize(vec3(roadTilt.x, 10.0, roadTilt.y)));
          float t = 27.9 / max(bounce.y, 0.02);
          vec2 at = vRoad + bounce.xz * t;
          float blur = 0.5 + t * 0.014;
          vec3 miss = (vec3(-7.5, 0.0, 7.5) - at.x) / blur;
          vec3 lamps = exp(-miss * miss);
          float mirror = mix(0.05, 0.5, pow(1.0 - clamp(toEye.y, 0.0, 1.0), 3.0));
          return vec3(1.0, 0.86, 0.66) * (lamps.x + lamps.y + lamps.z) * roofed(at.y) * mirror * 1.6 / blur + albedo * vec3(1.0, 0.74, 0.48) * 0.85;
        }

        /** Lamps and light strips, worked out in road space so every pool of light is drawn, near or far. */
        vec3 roadLights(vec3 toEye, vec3 albedo, float rough) {
          // Fine grain would break the mirrored lamps into dots, so most of it goes into a softer shine instead.
          vec3 n = normalize(vec3(roadTilt.x * 0.3, 1.0, roadTilt.y * 0.3));
          float alpha = max(rough * rough, 0.012) + (1.0 - roadPool) * 0.05;
          float alpha2 = alpha * alpha;
          float gloss = mix(0.045, 0.28, pow(1.0 - clamp(toEye.y, 0.0, 1.0), 4.0));
          vec3 light = vec3(0.0);
          float first = floor((vRoad.y - 20.0) / LAMP_GAP);
          for (int k = -1; k <= 2; k++) {
            float at = 20.0 + (first + float(k)) * LAMP_GAP;
            for (int side = -1; side <= 1; side += 2) {
              vec3 toLamp = vec3(float(side) * 5.6 - vRoad.x, 9.3, at - vRoad.y);
              float reach = dot(toLamp, toLamp);
              toLamp /= sqrt(reach);
              float cone = pow(toLamp.y, 3.0);
              light += albedo * 0.318 * 230.0 * cone * toLamp.y / (reach + 6.0);
              vec3 h = normalize(toLamp + toEye);
              float nh = max(dot(n, h), 0.0);
              float d = nh * nh * (alpha2 - 1.0) + 1.0;
              light += gloss * min(alpha2 / (3.1416 * d * d), 60.0) * 1.7 * smoothstep(0.03, 0.3, toLamp.y) / (1.0 + reach * 0.004);
            }
          }
          light *= mix(LAMP_COLOR, CABLE_COLOR, smoothstep(BRIDGE_FROM - 10.0, BRIDGE_FROM + 30.0, vRoad.y) * smoothstep(BRIDGE_TO + 10.0, BRIDGE_TO - 30.0, vRoad.y));
          vec3 bounce = reflect(-toEye, n);
          for (int side = -1; side <= 1; side += 2) {
            float wall = float(side) * STRIP_X;
            float t = (wall - vRoad.x) / (abs(bounce.x) < 1e-4 ? 1e-4 : bounce.x);
            if (t < 0.0 || t > 60.0) continue;
            float h = t * bounce.y - 0.55;
            float spread = 0.07 + t * alpha * 1.3;
            light += stripLight(vRoad.y + t * bounce.z) * exp(-h * h / (spread * spread)) * gloss * 5.0 * 0.07 / spread;
            float beside = abs(wall - vRoad.x);
            light += stripLight(vRoad.y) * albedo * 0.10 / (0.35 + beside * beside);
          }
          return light * max(uNight, uStorm);
        }
      `.replaceAll('LAMP_GAP', LAMP_GAP.toFixed(1)).replaceAll('STRIP_X', (EDGE + 0.23).toFixed(2))
        .replaceAll('HALL_FROM', TUNNEL.from.toFixed(1)).replaceAll('HALL_TO', TUNNEL.to.toFixed(1))
        .replaceAll('BRIDGE_FROM', NIGHT_BRIDGE.from.toFixed(1)).replaceAll('BRIDGE_TO', NIGHT_BRIDGE.to.toFixed(1)))
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 soft = fwidth(vRoad) * 0.75 + 0.004;
        deckUp = inverseTransformDirection(normalize(vNormal), viewMatrix);
        acrossRoad = normalize(vAcross);
        alongRoad = cross(deckUp, acrossRoad);
        vec4 nearTex = texture2D(uAsphalt, vRoad / 4.0);
        vec4 wideTex = texture2D(uAsphalt, vRoad.yx / 19.0 + 0.31);
        roadTex = vec4(nearTex.rg, mix(nearTex.ba, wideTex.ba, 0.35));
        vec4 blot = texture2D(uNoise, vRoad * vec2(0.045, 0.012));
        float broad = texture2D(uNoise, vRoad * vec2(0.016, 0.0037) + 0.37).a;

        // Four lanes, polished where tyres run and stained down the middle, between paler shoulders.
        float side = abs(vRoad.x);
        float lane = abs(fract((vRoad.x + 7.2) / 3.6) - 0.5) * 3.6;
        float carriageway = smoothstep(7.42 + soft.x, 7.42 - soft.x, side);
        roadWorn = band(lane, 0.8, 0.22, 0.26) * carriageway;
        float oil = band(lane, 0.0, 0.10, 0.42) * carriageway;
        float asphalt = 0.06 + roadTex.a * 0.21;
        // Lengths of lane were laid again later, a shade darker or paler.
        vec2 plot = vec2((vRoad.x + 7.2) / 3.6, vRoad.y / 37.0);
        float newer = (dice(floor(plot)) - 0.5) * step(0.55, dice(floor(plot) + 9.0));
        vec2 inPlot = abs(fract(plot) - 0.5);
        asphalt *= 1.0 + newer * 0.5 * smoothstep(0.5, 0.485, inPlot.x) * smoothstep(0.42, 0.36, inPlot.y) * carriageway;
        asphalt *= 1.0 - 0.3 * skids(vRoad, soft) * carriageway * smoothstep(0.2, 0.75, blot.b + roadTex.a * 0.5);
        asphalt *= (0.82 + broad * 0.36) * (1.0 + roadWorn * 0.16) * (1.0 - oil * 0.14);
        vec3 tone = asphalt * mix(vec3(1.12, 1.07, 1.0) * 1.55, vec3(1.0, 0.985, 1.0), carriageway);

        // Ribs along the shoulder that hum under a tyre.
        float ribs = band(side, 7.84, 0.17, soft.x) * smoothstep(0.35, 0.05, soft.y);
        roadRib = sin(vRoad.y * 20.944) * ribs;
        tone *= 1.0 + roadRib * 0.22;

        float dash = band(mod(vRoad.y, 12.0), 6.0, 2.1, soft.y);
        float lines = (band(side, 3.6, 0.075, soft.x) + band(side, 0.0, 0.075, soft.x)) * dash;
        lines += band(side, 7.35, 0.09, soft.x) + arrows(vRoad, soft) * 0.85;
        float scuffed = smoothstep(0.10, 0.5, roadTex.a + blot.b * 0.35);
        roadPaint = clamp(lines, 0.0, 1.0) * scuffed;
        tone = mix(tone, vec3(0.74, 0.72, 0.68), roadPaint * 0.94);

        // Glass studs between the dashes throw light back at the riders.
        float studs = (band(side, 3.6, 0.05, soft.x) + band(side, 0.0, 0.05, soft.x)) * band(mod(vRoad.y + 6.0, 12.0), 6.0, 0.06, soft.y);
        studs += band(side, 7.6, 0.05, soft.x) * band(mod(vRoad.y, 12.0), 6.0, 0.06, soft.y);
        roadStud = vec3(1.0, 0.72, 0.36) * studs;

        // Water settles in the low spots. More of it in the storm and after.
        float low = blot.a * 0.62 + (1.0 - wideTex.a) * 0.16 + blot.r * 0.22;
        float level = mix(0.86, 0.36, uWet);
        roadPool = smoothstep(level, level + 0.13, low) * smoothstep(EDGE_X, EDGE_X - 0.5, abs(vRoad.x));
        tone *= mix(1.0, 0.45, max(roadPool, uWet * 0.55));
        diffuseColor.rgb = tone;
      `.replaceAll('EDGE_X', EDGE.toFixed(2)))
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float dry = mix(roadTex.b * (0.86 - roadWorn * 0.16), 0.5, roadPaint * 0.6);
        dry = mix(dry, dry * 0.52, uWet);
        float roughnessFactor = mix(dry, 0.045, roadPool);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          roadTilt = (roadTex.rg * 2.0 - 1.0) * (1.0 - roadPool) * (1.0 - roadPaint * 0.5) * 0.5 + vec2(0.0, roadRib * 0.3);
          if (uStorm > 0.02) {
            // Rain rings on standing water.
            vec2 cell = floor(vRoad * 2.6);
            vec2 local = fract(vRoad * 2.6) - 0.5;
            float seed = fract(sin(dot(cell, vec2(12.98, 78.23))) * 43758.5);
            float age = fract(uTime * 1.7 + seed);
            float ring = sin((length(local) - age * 0.5) * 40.0) * smoothstep(0.08, 0.0, abs(length(local) - age * 0.5))
              * smoothstep(34.0, 8.0, length(vWorld - cameraPosition));
            roadTilt += normalize(local + 1e-4) * ring * (1.0 - age) * 0.12 * uStorm;
          }
          normal = normalize(normal + (viewMatrix * vec4(acrossRoad * roadTilt.x + alongRoad * roadTilt.y, 0.0)).xyz);
        }
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance += roadStud * mix(1.2, 7.0, max(uNight, uStorm)) * smoothstep(120.0, 30.0, length(vWorld - cameraPosition));
        float indoors = roofed(vRoad.y);
        if (uNight + uStorm + indoors > 0.02) {
          vec3 toEye = normalize(cameraPosition - vWorld);
          vec3 eye = vec3(dot(toEye, acrossRoad), dot(toEye, deckUp), dot(toEye, alongRoad));
          if (indoors > 0.0) totalEmissiveRadiance += hallLights(eye, diffuseColor.rgb) * indoors;
          else totalEmissiveRadiance += roadLights(eye, diffuseColor.rgb, roughnessFactor);
        }
      `)
      .replace('#include <aomap_fragment>', /* glsl */ `
        reflectedLight.indirectDiffuse *= 1.0 - indoors * 0.9;
        reflectedLight.indirectSpecular *= 1.0 - indoors * 0.85;
      `)
  } })
}

/** Light strip along both barriers. Colour and rhythm follow the time of day. */
function stripMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: air,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vRoad;
      void main() {
        vRoad = uv;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vRoad;
      ${AIR_UNIFORMS}
      ${AIR_FUNCTIONS}
      ${STRIP_LIGHT}
      void main() {
        gl_FragColor = vec4(throughAir(stripLight(vRoad.y), vWorld, cameraPosition), streak(vWorld, cameraPosition));
      }
    `,
  })
}

/** Arrows that race forward over the boost pads and up the ramps. */
function arrowMaterial(hue: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...air, uHue: { value: new THREE.Color(hue) } },
    ...ADD_LIGHT,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      uniform vec3 uHue;
      ${AIR_UNIFORMS}
      void main() {
        float across = abs(vUv.x - 0.5) * 2.0;
        float arrow = fract(vUv.y * 4.0 + across * 0.55 - uTime * 2.6);
        float shape = smoothstep(0.42, 0.5, arrow) * smoothstep(1.0, 0.92, arrow);
        float edge = smoothstep(0.88, 0.94, across) * 0.7;
        float fade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float haze = exp(-pow(length(vWorld - cameraPosition) * uFog, 1.25));
        gl_FragColor = vec4(uHue * (shape * 1.7 + edge + 0.10) * fade * haze, 1.0);
      }
    `,
  })
}

function patchOnRoad(from: number, length: number, x: number, halfWidth: number, rise: (t: number) => number): THREE.BufferGeometry {
  const rows = 8
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let i = 0; i <= rows; i += 1) {
    const t = i / rows
    for (const side of [-1, 1]) {
      const point = roadPoint(from + length * t, x + side * halfWidth, rise(t))
      positions.push(point.x, point.y, point.z)
      uvs.push(side * 0.5 + 0.5, t)
    }
    if (i < rows) {
      const a = i * 2
      index.push(a, a + 1, a + 3, a, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  return geometry
}

const FRAME = createFrame()
const DECK: SweepPart[] = [{ outline: [[-EDGE, 0], [EDGE, 0]] }]

/**
 * The surface of the road. Every corner knows which way is across. Kilometres from the middle of the map, numbers are
 * too coarse to work that out from one pixel to the next, and mirrored lamps would break up into a weave.
 */
function deckGeometry(from: number, to: number): THREE.BufferGeometry {
  const geometry = sweep(DECK, from, to, 4)
  const uv = geometry.getAttribute('uv')
  const across = Array.from({ length: uv.count }, (_, i) => {
    const { x, y, z } = frameAt(uv.getY(i), FRAME).right
    return [x, y, z]
  })
  return geometry.setAttribute('across', new THREE.Float32BufferAttribute(across.flat(), 3))
}

const CONCRETE = [0, 0.86, 0, 0] as const
const DARK_STEEL = [1, 0.42, 0.8, 0] as const
const RAIL_PAINT = [6, 0.45, 0.1, 0] as const

/** Where the handrail runs: distance from the middle of the road, and the heights of its two bars. */
export const RAIL = { x: EDGE + 0.38, top: 1.06, middle: 0.84 } as const

const pipe = (x: number, h: number, radius: number): SweepPart => ({
  surface: RAIL_PAINT,
  outline: Array.from({ length: 7 }, (_, i): [number, number] => [x - Math.cos(i * (TAU / 6)) * radius, h + Math.sin(i * (TAU / 6)) * radius]),
})

/** Handrails on both barriers. Too thin to throw a shadow worth having. */
const RAILS: SweepPart[] = [-1, 1].flatMap((side) => [pipe(side * RAIL.x, RAIL.top, 0.055), pipe(side * RAIL.x, RAIL.middle, 0.032)])

/** Barriers and the box girder that holds the road up. */
const SHELL: SweepPart[] = [
  { surface: CONCRETE, outline: [[EDGE, 0], [EDGE + 0.16, 0.22], [EDGE + 0.24, 0.62], [EDGE + 0.52, 0.62], [EDGE + 0.6, -0.1]] },
  { surface: CONCRETE, outline: [[-EDGE - 0.6, -0.1], [-EDGE - 0.52, 0.62], [-EDGE - 0.24, 0.62], [-EDGE - 0.16, 0.22], [-EDGE, 0]] },
  {
    surface: CONCRETE,
    outline: [
      [EDGE + 0.6, -0.1], [EDGE + 0.6, -0.5], [EDGE - 1.6, -0.95], [EDGE - 3, -2.6], [-EDGE + 3, -2.6], [-EDGE + 1.6, -0.95],
      [-EDGE - 0.6, -0.5], [-EDGE - 0.6, -0.1],
    ],
  },
  { surface: DARK_STEEL, outline: [[EDGE - 3.2, -2.62], [EDGE - 3.6, -2.95], [EDGE - 4.2, -2.62]] },
  { surface: DARK_STEEL, outline: [[-EDGE + 4.2, -2.62], [-EDGE + 3.6, -2.95], [-EDGE + 3.2, -2.62]] },
]

const STRIP: SweepPart[] = [
  { outline: [[EDGE + 0.225, 0.5], [EDGE + 0.235, 0.6]] },
  { outline: [[-EDGE - 0.235, 0.6], [-EDGE - 0.225, 0.5]] },
]

export interface Road {
  group: THREE.Group
  dispose: () => void
}

export function createRoad(textures: BakedTextures, structure: THREE.Material): Road {
  const group = new THREE.Group()
  const deck = deckMaterial(textures)
  const strip = stripMaterial()
  const padArrows = arrowMaterial('#39c6ff')
  const rampArrows = arrowMaterial('#ff9a2e')
  const geometries: THREE.BufferGeometry[] = []

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, shadows: { cast?: boolean; receive?: boolean } = {}) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = shadows.cast ?? false
    mesh.receiveShadow = shadows.receive ?? false
    geometries.push(geometry)
    group.add(mesh)
    return mesh
  }

  eachChunk(100, (from, to) => {
    for (const [a, b] of aroundGap(from, to)) {
      add(deckGeometry(a, b), deck, { receive: true })
      add(sweep(SHELL, a, b, 5), structure, { cast: true, receive: true })
      add(sweep(STRIP, a, b, 5), strip)
    }
  })
  eachChunk(300, (from, to) => {
    for (const [a, b] of aroundGap(from, to)) add(sweep(RAILS, a, b, 5), structure, { receive: true })
  })

  for (const pad of PADS) {
    const mesh = add(patchOnRoad(pad.s, PAD_LENGTH, pad.x, PAD_HALF_WIDTH, () => 0.03), padArrows)
    mesh.renderOrder = 6
  }
  for (const ramp of RAMPS) {
    const half = Math.min(ramp.halfWidth, EDGE - 0.1)
    const mesh = add(patchOnRoad(ramp.from, ramp.length, ramp.x, half, (t) => t * ramp.height + 0.05), rampArrows)
    mesh.renderOrder = 6
  }
  const finish = add(patchOnRoad(TRACK_LENGTH - 2, 4, 0, EDGE, () => 0.02), chequerMaterial())
  finish.renderOrder = 6

  return {
    group,
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose())
      for (const material of [deck, strip, padArrows, rampArrows]) material.dispose()
    },
  }
}

function chequerMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })
  return withAir(material, { key: 'chequer', extend: (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCheck;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCheck = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCheck;')
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 q = floor(vCheck * vec2(20.0, 4.0));
        diffuseColor.rgb = vec3(mix(0.03, 0.85, mod(q.x + q.y, 2.0)));
      `)
  } })
}

/** Splits a stretch of road so nothing is built across the broken bridge. */
function aroundGap(from: number, to: number): Array<[number, number]> {
  if (to <= GAP.from || from >= GAP.to) return [[from, to]]
  const pieces: Array<[number, number]> = []
  if (from < GAP.from) pieces.push([from, GAP.from])
  if (to > GAP.to) pieces.push([GAP.to, to])
  return pieces
}
