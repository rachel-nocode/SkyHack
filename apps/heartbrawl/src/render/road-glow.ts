import * as THREE from 'three'
import { roadMatrix } from './ribbon'
import { scrap } from './shape'

const VERTEX = /* glsl */ `
attribute vec4 aLight;
attribute float aShape;
varying vec4 vLight;
varying vec2 vUv;
flat varying int vShape;
void main() {
  vLight = aLight;
  vShape = int(aShape + 0.5);
  vUv = vec2(position.x, -position.z) * 2.0;
  gl_Position = projectionMatrix * (viewMatrix * (instanceMatrix * vec4(position, 1.0)));
}
`

const FRAGMENT = /* glsl */ `
varying vec4 vLight;
varying vec2 vUv;
flat varying int vShape;
void main() {
  float r = length(vUv);
  float power;
  if (vShape == 1) {
    power = smoothstep(0.16, 0.0, abs(r - 0.8)) + smoothstep(0.85, 0.0, r) * 0.22;
  } else if (vShape == 2) {
    // A headlight: narrow at the bike, wide and soft ahead.
    float ahead = clamp(vUv.y * 0.5 + 0.5, 0.0, 1.0);
    float off = vUv.x / mix(0.12, 0.85, ahead);
    power = exp(-off * off * 2.2) * smoothstep(0.0, 0.16, ahead) * pow(1.0 - ahead, 1.3) * 1.8;
  } else if (vShape == 3) {
    // Light smeared towards the viewer on wet tarmac.
    power = exp(-vUv.x * vUv.x * 5.0) * smoothstep(-1.0, 0.7, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
  } else if (vShape == 4) {
    // The dark under something that touches the road along its whole length.
    vec2 off = abs(vUv);
    power = smoothstep(1.0, 0.15, off.x) * smoothstep(1.0, 0.62, off.y);
  } else if (vShape == 5) {
    // A wave running outwards: sharp in front, and fading behind.
    power = pow(smoothstep(0.5, 0.95, r), 4.0) * smoothstep(1.0, 0.95, r);
  } else if (vShape == 6) {
    // An arrow pointing ahead.
    float off = abs(vUv.y + abs(vUv.x) * 1.1 - 0.42);
    power = (1.0 - smoothstep(0.2, 0.42, off)) * (1.0 - smoothstep(0.86, 1.0, abs(vUv.x)));
  } else {
    power = pow(max(0.0, 1.0 - r), 1.5);
  }
  if (power < 0.003) discard;
  gl_FragColor = vec4(vLight.rgb * power, clamp(vLight.a * power, 0.0, 1.0));
}
`

const SHAPES = ['soft', 'ring', 'beam', 'smear', 'contact', 'wave', 'arrow'] as const
export type GlowShape = (typeof SHAPES)[number]

const matrix = new THREE.Matrix4()
const size = new THREE.Matrix4()

/** Light and shade lying on the road: contact shadows, headlights, reflections, target rings, shock waves, arrows. */
export class RoadGlow {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private readonly lights: THREE.InstancedBufferAttribute
  private readonly shapes: THREE.InstancedBufferAttribute
  private readonly capacity: number
  private count = 0

  constructor(capacity: number) {
    this.capacity = capacity
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.lights = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.shapes = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aLight', this.lights)
    geometry.setAttribute('aShape', this.shapes)
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    })
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
  }

  begin(): void {
    this.count = 0
  }

  light(shape: GlowShape, s: number, x: number, width: number, length: number, color: THREE.Color, power: number): void {
    if (power > 0.002) this.add(shape, s, x, width, length, color.r * power, color.g * power, color.b * power, 0)
  }

  shade(s: number, x: number, width: number, length: number, darkness: number): void {
    if (darkness > 0.01) this.add('contact', s, x, width, length, 0, 0, 0, darkness)
  }

  private add(shape: GlowShape, s: number, x: number, width: number, length: number, r: number, g: number, b: number, cover: number): void {
    if (this.count >= this.capacity) return
    roadMatrix(s, x, 0.018, matrix).multiply(size.makeScale(width, 1, length))
    this.mesh.setMatrixAt(this.count, matrix)
    this.lights.setXYZW(this.count, r, g, b, cover)
    this.shapes.setX(this.count, SHAPES.indexOf(shape))
    this.count += 1
  }

  end(): void {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.lights.needsUpdate = true
    this.shapes.needsUpdate = true
  }

  dispose(): void {
    scrap(this.mesh)
  }
}
