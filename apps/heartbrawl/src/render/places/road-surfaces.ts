import * as THREE from 'three'
import { ROAD_HALF_WIDTH } from '../../sim/track'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS, withAir } from '../atmosphere'
import type { BakedTextures } from '../bake'
import { ADD_LIGHT } from '../materials'
import { BESIDE, type RoadsideGlow } from './roadside-glow'

/** What the road itself is made of: tarmac, light strips, and the arrows and chequers painted on it. */

const EDGE = ROAD_HALF_WIDTH
/** Metres between street lamps, and where the first pair stands. */
export const LAMP_GAP = 45
export const FIRST_LAMP = 20
/** Most bridges one road can have. Their cables light the road at night. */
export const MOST_BRIDGES = 4

/**
 * The road works out the light of every lamp, hall and cable by itself, near or far. So it has to
 * know where on this road they are, and which colours they have.
 */
export const ground = {
  /** From where to where the road runs through a building. */
  uHall: { value: new THREE.Vector2() },
  uBridges: { value: Array.from({ length: MOST_BRIDGES }, () => new THREE.Vector2()) },
  uStreet: { value: new THREE.Color() },
  uBridge: { value: new THREE.Color() },
  /** The light strips by day, in a storm, in the dark, and what they turn into along the last part of the road. */
  uStripDay: { value: new THREE.Color() },
  uStripStorm: { value: new THREE.Color() },
  uStripDark: { value: new THREE.Color() },
  uStripLate: { value: new THREE.Color() },
  uStripTurn: { value: new THREE.Vector2() },
}

/** Colour of the light strip on the barriers, by distance along the road. Its pulses have hard ends, so the road needs them blurred over a few metres. */
const STRIP_LIGHT = /* glsl */ `
uniform vec3 uStripDay;
uniform vec3 uStripStorm;
uniform vec3 uStripDark;
uniform vec3 uStripLate;
uniform vec2 uStripTurn;
vec3 stripLight(float s, float blur) {
  vec3 dark = mix(uStripDark, uStripLate, smoothstep(uStripTurn.x, uStripTurn.y, s));
  vec3 hue = mix(mix(uStripDay, uStripStorm, uStorm), dark, smoothstep(0.6, 1.0, uNight));
  float along = fract(s / 26.0 - uTime * 1.6);
  float soft = clamp(blur / 26.0, 0.01, 0.4);
  float chase = smoothstep(0.55, 1.0 - soft, along) * smoothstep(0.0, soft, 1.0 - along);
  return hue * mix(0.8, 3.4, max(uNight, uStorm * 0.9)) * (0.55 + chase * 1.1);
}
`

/** Metres from the middle of the road to where signs hang and fires burn, and how high they reach. */
const BESIDE_WALL = { x: 13, high: 15 } as const

function deckMaterial(textures: BakedTextures, glow: RoadsideGlow): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  return withAir(material, { key: 'deck', lamps: false, extend: (shader) => {
    Object.assign(shader.uniforms, ground, { uAsphalt: { value: textures.asphalt }, uBeside: { value: glow.texture }, uBesideSpan: { value: glow.span } })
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
        ${BESIDE}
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

        uniform vec2 uHall;
        uniform vec2 uBridges[BRIDGES];
        uniform vec3 uStreet;
        uniform vec3 uBridge;
        /** 1 under the roof of the hall, 0 under the sky. */
        float roofed(float s) { return smoothstep(uHall.x - 2.0, uHall.x + 10.0, s) * smoothstep(uHall.y + 2.0, uHall.y - 10.0, s); }
        /** 1 on a bridge, where glowing cables take over from the street lamps. */
        float bridged(float s) {
          float on = 0.0;
          for (int i = 0; i < BRIDGES; i++) on = max(on, smoothstep(uBridges[i].x - 10.0, uBridges[i].x + 30.0, s) * smoothstep(uBridges[i].y + 10.0, uBridges[i].y - 30.0, s));
          return on;
        }

        /** Signs and fires beside the road: what they throw on it, and their long reflections where it is wet or worn smooth. */
        vec3 besideLights(vec3 toEye, vec3 bounce, vec3 albedo, float alpha, float gloss) {
          vec3 light = vec3(0.0);
          for (int side = -1; side <= 1; side += 2) {
            float wall = float(side) * WALL_X;
            float away = abs(wall - vRoad.x);
            light += beside(vRoad.y, float(side), away) * albedo * 13.0 / (30.0 + away * away);
            float t = (wall - vRoad.x) / (abs(bounce.x) < 1e-4 ? 1e-4 : bounce.x);
            if (t < 0.0 || t > 420.0) continue;
            // Seen from this low, a rough mirror smears a light up and down, and hardly at all from side to side.
            float smear = t * alpha;
            float blur = 0.4 + t * t / away * alpha * max(toEye.y, 0.02) * 1.5;
            float h = t * bounce.y;
            float seen = smoothstep(-0.5 - smear, 1.5 + smear, h) * smoothstep(WALL_HIGH + smear * 2.0 + 6.0, WALL_HIGH - 6.0, h) * WALL_HIGH / (WALL_HIGH + smear);
            light += beside(vRoad.y + t * bounce.z, float(side), blur) * seen * gloss * 1.5 * exp(-t * uFog * 1.5);
          }
          return light;
        }

        /** The three long lamps under that roof, mirrored in the road, and the light that fills the hall. */
        vec3 hallLights(vec3 toEye, vec3 albedo) {
          vec3 bounce = reflect(-toEye, normalize(vec3(roadTilt.x, 10.0, roadTilt.y)));
          float t = 27.9 / max(bounce.y, 0.02);
          vec2 at = vRoad + bounce.xz * t;
          float blur = 0.5 + t * 0.014;
          vec3 miss = (vec3(-7.5, 0.0, 7.5) - at.x) / blur;
          vec3 lamps = exp(-miss * miss);
          float mirror = mix(0.05, 0.5, pow(1.0 - clamp(toEye.y, 0.0, 1.0), 3.0));
          return mix(uRoofGlow.rgb, vec3(1.0), 0.4) * (lamps.x + lamps.y + lamps.z) * roofed(at.y) * mirror * 1.6 / blur + albedo * uRoofGlow.rgb * 0.85;
        }

        /** The lamps on both sides, or whatever a bridge has instead, worked out in road space so every pool of light is drawn, near or far. */
        vec3 lampLights(vec3 toEye, vec3 n, vec3 albedo, float alpha, float gloss) {
          float alpha2 = alpha * alpha;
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
          return light * mix(uStreet, uBridge, bridged(vRoad.y));
        }

        vec3 stripLights(vec3 bounce, vec3 albedo, float alpha, float gloss) {
          vec3 light = vec3(0.0);
          for (int side = -1; side <= 1; side += 2) {
            float wall = float(side) * STRIP_X;
            float t = (wall - vRoad.x) / (abs(bounce.x) < 1e-4 ? 1e-4 : bounce.x);
            if (t < 0.0 || t > 60.0) continue;
            float h = t * bounce.y - 0.55;
            float spread = 0.07 + t * alpha * 1.3;
            light += stripLight(vRoad.y + t * bounce.z, 1.0 + t * alpha * 9.0) * exp(-h * h / (spread * spread)) * gloss * 5.0 * 0.07 / spread;
            float away = abs(wall - vRoad.x);
            light += stripLight(vRoad.y, 2.0 + away * 2.0) * albedo * 0.10 / (0.35 + away * away);
          }
          return light;
        }

        /** All the light that the road works out by itself. \`indoors\` is 1 under the roof of a hall. */
        vec3 roadLights(vec3 toEye, vec3 albedo, float rough, float indoors) {
          // Fine grain would break the mirrored lamps into dots, so most of it goes into a softer shine instead.
          vec3 n = normalize(vec3(roadTilt.x * 0.3, 1.0, roadTilt.y * 0.3));
          vec3 bounce = reflect(-toEye, n);
          float alpha = max(rough * rough, 0.012) + (1.0 - roadPool) * 0.05;
          float gloss = mix(0.045, 0.28, pow(1.0 - clamp(toEye.y, 0.0, 1.0), 4.0));
          float dark = max(uNight, uStorm);
          vec3 light = vec3(0.0);
          if (indoors > 0.0) light += hallLights(toEye, albedo) * indoors;
          if (dark > 0.0) {
            light += besideLights(toEye, bounce, albedo, alpha, gloss) * dark;
            if (indoors < 1.0) light += (lampLights(toEye, n, albedo, alpha, gloss) + stripLights(bounce, albedo, alpha, gloss)) * dark * (1.0 - indoors);
          }
          return light;
        }
      `.replaceAll('LAMP_GAP', LAMP_GAP.toFixed(1)).replaceAll('WALL_X', BESIDE_WALL.x.toFixed(1)).replaceAll('WALL_HIGH', BESIDE_WALL.high.toFixed(1)).replaceAll('STRIP_X', (EDGE + 0.23).toFixed(2)).replaceAll('BRIDGES', String(MOST_BRIDGES)))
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
        roadPool = smoothstep(level, level + 0.13, low);
        // At speed the moon would go on and off between them, so there the road is as wet everywhere as it is on the whole.
        roadPool = mix(roadPool, uWet * uWet * 0.8, racing(vWorld, cameraPosition));
        roadPool *= smoothstep(EDGE_X, EDGE_X - 0.5, abs(vRoad.x));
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
          totalEmissiveRadiance += roadLights(eye, diffuseColor.rgb, roughnessFactor, indoors);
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
    uniforms: { ...air, ...ground },
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vRoad;
      void main() {
        vRoad = uv;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * (viewMatrix * vec4(vWorld, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vRoad;
      ${AIR_UNIFORMS}
      ${AIR_FUNCTIONS}
      ${STRIP_LIGHT}
      void main() {
        gl_FragColor = vec4(throughAir(stripLight(vRoad.y, 0.0), vWorld, cameraPosition), streak(vWorld, cameraPosition));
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
        gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      uniform vec3 uHue;
      ${AIR_UNIFORMS}
      ${AIR_FUNCTIONS}
      void main() {
        float away = length(vWorld - cameraPosition);
        float across = abs(vUv.x - 0.5) * 2.0;
        float arrow = fract(vUv.y * 4.0 + across * 0.55 - uTime * 2.6);
        float shape = smoothstep(0.42, 0.5, arrow) * (1.0 - smoothstep(0.92, 1.0, arrow));
        // Right under the wheels they melt into a faint glow at speed.
        shape = mix(shape, 0.13, racing(vWorld, cameraPosition));
        float edge = smoothstep(0.88, 0.94, across) * 0.7;
        float fade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float haze = exp(-pow(away * uFog, 1.25));
        gl_FragColor = vec4(uHue * (shape * 1.7 + edge + 0.10) * fade * haze, 1.0);
      }
    `,
  })
}

/** The finish line. */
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

export interface RoadSurfaces {
  deck: THREE.Material
  strip: THREE.Material
  padArrows: THREE.Material
  rampArrows: THREE.Material
  chequers: THREE.Material
}

export const createRoadSurfaces = (textures: BakedTextures, glow: RoadsideGlow): RoadSurfaces => ({
  deck: deckMaterial(textures, glow), strip: stripMaterial(), padArrows: arrowMaterial('#39c6ff'), rampArrows: arrowMaterial('#ff9a2e'), chequers: chequerMaterial(),
})
