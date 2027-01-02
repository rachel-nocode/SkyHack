import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from './atmosphere'
import { ADD_LIGHT } from './materials'

/** A heart made of light, with the line of a heartbeat running through it. There is one in the box on the bike, and one on the hospital. */

/** How much bigger than the heart its card is, to leave room for the glow. */
const CARD = 1.7
/** The deep red of the one on the hospital. */
const RED = new THREE.Color(1, 0.05, 0.15)

const VERTEX = /* glsl */ `
varying vec2 vCard;
varying vec3 vWorld;
void main() {
  vCard = uv * 2.0 - 1.0;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * (viewMatrix * world);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
uniform vec3 uTone;
uniform float uSqueeze;
uniform float uWide;
uniform float uClock;
varying vec2 vCard;
varying vec3 vWorld;
/** How far a point is from the edge of a heart that is about 1 high. Inside is negative. */
float heart(vec2 p) {
  p = vec2(abs(p.x), p.y + 0.56);
  if (p.x + p.y > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
  vec2 side = p - 0.5 * max(p.x + p.y, 0.0);
  vec2 tip = p - vec2(0.0, 1.0);
  return sqrt(min(dot(tip, tip), dot(side, side))) * sign(p.x - p.y);
}
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 along = b - a;
  return length(p - a - along * clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0));
}
/** How far a point is from the line that one heartbeat draws on a screen. */
float trace(vec2 p) {
  const vec2 spots[11] = vec2[](vec2(-0.7, 0.0), vec2(-0.33, 0.0), vec2(-0.27, 0.07), vec2(-0.21, 0.0), vec2(-0.14, 0.0), vec2(-0.09, -0.08), vec2(-0.01, 0.3), vec2(0.1, -0.26), vec2(0.17, 0.0), vec2(0.24, 0.07), vec2(0.31, 0.0));
  float near = segment(p, spots[10], vec2(0.7, 0.0));
  for (int i = 0; i < 10; i++) near = min(near, segment(p, spots[i], spots[i + 1]));
  return near;
}
/** A soft line of light: 1 in the middle, and gone a little further out. */
float ridge(float off) {
  return exp(-off * off);
}
void main() {
  vec2 p = vCard * 0.86 / (1.0 + 0.045 * uSqueeze);
  float d = heart(p);
  float dist = length(vWorld - cameraPosition);
  float thin = max(0.012, dist * uPixel * 1.7 / uWide);
  float rim = ridge((d + 0.02) / thin) + 0.4 * ridge((d + 0.09) / thin);
  float inside = smoothstep(0.012, -0.012, d);
  float line = ridge(trace(p - vec2(0.0, 0.06)) / (thin * 0.7)) * smoothstep(-0.1, -0.13, d);
  // A bright dot runs along the line, with a tail behind it.
  float behind = fract(uClock * 0.55 - p.x * 1.05);
  float glow = exp(-max(d, 0.0) * 7.0) * (1.0 - smoothstep(0.75, 1.0, max(abs(vCard.x), abs(vCard.y))));
  vec3 c = uTone * mix(glow * (0.24 + 0.4 * uSqueeze), (0.34 + 0.5 * uSqueeze) * (0.7 + 0.7 * p.y + 0.9 * exp(min(d, 0.0) * 9.0)), inside);
  c += (uTone * 2.6 + 0.2) * rim * (1.3 + uSqueeze * 1.1);
  c += mix(uTone, vec3(1.0), 0.8) * line * (0.7 + 3.2 * exp(-behind * 5.0));
  float clear = exp(-hazeTo(vWorld, cameraPosition, dist) * 0.4);
  gl_FragColor = vec4(c * clear, inside * 0.86 * clear);
}
`

export interface HeartMaterial extends THREE.ShaderMaterial {
  uniforms: typeof air & {
    uTone: { value: THREE.Color }
    /** How far into a beat it is, from 0 to 1. */
    uSqueeze: { value: number }
    /** Metres from side to side. */
    uWide: { value: number }
    /** Seconds, for the dot that runs along the line. */
    uClock: { value: number }
  }
}

/** For a heart this many metres wide. It hides what is behind it, and still throws its light over everything around it. A heart can have a clock of its own. */
export function heartMaterial(wide: number, clock: { value: number } = air.uTime): HeartMaterial {
  const uniforms = { ...air, uTone: { value: RED.clone() }, uSqueeze: { value: 0 }, uWide: { value: wide }, uClock: clock }
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, ...ADD_LIGHT, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }) as HeartMaterial
}

/** What to draw it on, standing up and facing +Z. */
export const heartCard = (wide: number): THREE.PlaneGeometry => new THREE.PlaneGeometry(wide * CARD, wide * CARD)
