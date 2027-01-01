import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'
import { ADD_LIGHT } from '../materials'
import { roadMatrix } from '../ribbon'
import { Painted } from './painted'
import type { Site } from './site'

/** A moth made of light, as wide as a house is high, that beats its wings over the road. */

const PAGE = 512

/** One wing, spread to the right, with half a body along its left edge. */
function drawWing(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, PAGE, PAGE)
  const fore = new Path2D('M 8 250 C 60 120 250 20 440 34 C 512 44 500 120 452 176 C 390 244 220 282 8 286 Z')
  const hind = new Path2D('M 8 292 C 120 286 270 300 316 356 C 344 400 300 436 262 430 C 250 470 196 500 172 470 C 100 440 40 380 8 320 Z')
  const line = (path: Path2D, color: string, thick: number) => {
    ctx.strokeStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = thick * 3
    ctx.lineWidth = thick
    ctx.stroke(path)
    ctx.shadowBlur = 0
  }
  for (const [wing, from, to] of [[fore, '#2a5cff', '#ff3fa0'], [hind, '#7a34e0', '#ff7a5a']] as const) {
    const wash = ctx.createRadialGradient(0, 270, 30, 0, 270, 520)
    wash.addColorStop(0, `${from}66`)
    wash.addColorStop(1, `${to}aa`)
    ctx.save()
    ctx.fillStyle = wash
    ctx.fill(wing)
    ctx.clip(wing)
    // Veins fan out from the shoulder, and bands run along the edge.
    for (let i = -7; i <= 9; i += 1) {
      const vein = new Path2D()
      vein.moveTo(0, 270)
      vein.quadraticCurveTo(200, 270 - i * 22, 540, 270 - i * 52)
      line(vein, 'rgba(150, 240, 255, 0.5)', 2.5)
    }
    for (const reach of [330, 380, 410]) {
      const band = new Path2D()
      band.ellipse(0, 270, reach * 1.08, reach * 0.62, 0, 0, Math.PI * 2)
      line(band, 'rgba(255, 190, 240, 0.6)', reach === 380 ? 12 : 4)
    }
    ctx.restore()
    line(wing, '#7fe9ff', 7)
  }
  for (const [x, y, size] of [[330, 128, 40], [214, 372, 30]] as const) {
    for (const [scale, color] of [[1, '#ffd98a'], [0.66, '#ff4fa0'], [0.34, '#eaffff']] as const) {
      const eye = new Path2D()
      eye.arc(x, y, size * scale, 0, Math.PI * 2)
      ctx.fillStyle = `${color}88`
      ctx.fill(eye)
      line(eye, color, 5)
    }
  }
  const body = new Path2D('M 0 196 Q 26 200 24 250 Q 30 330 0 420')
  line(body, '#eaffff', 8)
  const feeler = new Path2D('M 4 200 Q 30 120 96 86')
  line(feeler, '#7fe9ff', 6)
}

export const paintedWing = () => new Painted(PAGE, PAGE, drawWing)

const VERTEX = /* glsl */ `
attribute float aSide;
varying vec2 vPage;
varying vec3 vWorld;
uniform float uTime;
void main() {
  // The tip follows the shoulder a little later.
  float beat = uTime * 2.1 - position.x * 0.9;
  float lift = 0.34 + 0.5 * sin(beat);
  vec3 at = vec3(aSide * position.x * cos(lift), position.y + position.x * sin(lift) * 0.3 + 0.03 * sin(uTime * 2.1 + 1.2), position.x * sin(lift));
  vPage = vec2(position.x, position.y + 0.5);
  vec4 world = modelMatrix * vec4(at, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * (viewMatrix * world);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
uniform sampler2D uWing;
varying vec2 vPage;
varying vec3 vWorld;
void main() {
  // Now and then a few rows jump sideways, like a bad projector.
  float row = floor(vPage.y * 40.0);
  float slip = step(0.985, fract(sin(row * 12.9 + floor(uTime * 9.0) * 78.2) * 43758.5)) * 0.05;
  vec3 c = texture2D(uWing, vec2(clamp(vPage.x + slip, 0.0, 1.0), vPage.y)).rgb;
  float dist = length(vWorld - cameraPosition);
  float line = 0.5 + 0.5 * sin(vWorld.y * 5.0 - uTime * 7.0);
  float lines = mix(line, 0.5, smoothstep(0.15, 0.5, dist * uPixel));
  float hum = 0.94 + 0.06 * sin(uTime * 31.0);
  gl_FragColor = vec4(chill(c * (0.75 + lines * 0.75) * hum * 1.5 * exp(-hazeTo(vWorld, cameraPosition, dist) * 0.6), dist), 1.0);
}
`

export const hologramMaterial = (wing: Painted): THREE.Material =>
  new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...air, uWing: { value: wing.texture } }, side: THREE.DoubleSide, ...ADD_LIGHT })

/** Hangs it over the road at `s`, facing the riders. */
export function hologram(site: Site, s: number, high: number, span: number): void {
  site.surfaces.wing.open()
  const shape = new THREE.PlaneGeometry(1, 1, 12, 1).translate(0.5, 0, 0)
  for (const side of [-1, 1]) {
    const wing = side === 1 ? shape : shape.clone()
    wing.setAttribute('aSide', new THREE.Float32BufferAttribute(new Array<number>(wing.getAttribute('position').count).fill(side), 1))
    const mesh = site.add(wing, site.surfaces.hologram)
    mesh.applyMatrix4(roadMatrix(s, 0, high, undefined, true).multiply(new THREE.Matrix4().makeRotationX(0.18)).multiply(new THREE.Matrix4().makeScale(span / 2, span / 2, span / 2)))
    mesh.frustumCulled = false
    mesh.renderOrder = 8
  }
}
