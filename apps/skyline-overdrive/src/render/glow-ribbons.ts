import * as THREE from 'three'
import { STEADY_LIGHT } from './materials'
import { scrap } from './shape'

const VERTEX = /* glsl */ `
attribute vec4 aGlow;
attribute float aEdge;
varying vec4 vGlow;
varying float vEdge;
void main() {
  vGlow = aGlow;
  vEdge = aEdge;
  // A ribbon running past the lens would fill the screen, so it fades out first.
  vGlow.a *= smoothstep(1.2, 5.0, length(cameraPosition - position));
  gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.0));
}
`

const FRAGMENT = /* glsl */ `
varying vec4 vGlow;
varying float vEdge;
void main() {
  vec4 glow = clamp(vGlow, 0.0, 32.0);
  float across = max(0.0, 1.0 - abs(vEdge));
  float core = pow(across, 5.0);
  vec3 color = glow.rgb * (across * across * 0.5 + core * 1.6) + vec3(core * 0.35 * max(glow.r, max(glow.g, glow.b)));
  if (across * glow.a < 0.01) discard;
  gl_FragColor = vec4(color * glow.a, min(glow.a * (across * across + core * 2.0), 1.0));
}
`

const side = new THREE.Vector3()
const along = new THREE.Vector3()
const toEye = new THREE.Vector3()

/** Glowing ribbons that always turn to face the camera: light trails, swing arcs, lightning. */
export class GlowRibbons {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly positions: THREE.BufferAttribute
  private readonly glows: THREE.BufferAttribute
  private readonly index: THREE.BufferAttribute
  private readonly eye = new THREE.Vector3()
  private vertices = 0
  private indices = 0
  private readonly capacity: number

  constructor(capacity: number) {
    this.capacity = capacity
    const geometry = new THREE.BufferGeometry()
    const attribute = (size: number) => new THREE.BufferAttribute(new Float32Array(capacity * 2 * size), size).setUsage(THREE.DynamicDrawUsage)
    this.positions = attribute(3)
    this.glows = attribute(4)
    this.index = new THREE.BufferAttribute(new Uint16Array(capacity * 6), 1).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', this.positions)
    geometry.setAttribute('aGlow', this.glows)
    geometry.setAttribute('aEdge', new THREE.BufferAttribute(Float32Array.from({ length: capacity * 2 }, (_, i) => (i % 2 ? -1 : 1)), 1))
    geometry.setIndex(this.index)
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, ...STEADY_LIGHT }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 19
  }

  begin(camera: THREE.Vector3): void {
    this.eye.copy(camera)
    this.vertices = 0
    this.indices = 0
  }

  /** `width` and `strength` are asked for each point, from 0 at the start to 1 at the end. */
  strand(points: readonly THREE.Vector3[], color: THREE.Color, width: (t: number) => number, strength: (t: number) => number): void {
    const count = points.length
    if (count < 2 || this.vertices / 2 + count > this.capacity) return
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1)
      along.subVectors(points[Math.min(count - 1, i + 1)], points[Math.max(0, i - 1)])
      toEye.subVectors(this.eye, points[i])
      side.crossVectors(along, toEye)
      const size = side.length()
      side.multiplyScalar(size > 1e-6 ? (width(t) * 0.5) / size : 0)
      const at = this.vertices
      const { x, y, z } = points[i]
      this.positions.setXYZ(at, x + side.x, y + side.y, z + side.z)
      this.positions.setXYZ(at + 1, x - side.x, y - side.y, z - side.z)
      const power = strength(t)
      this.glows.setXYZW(at, color.r, color.g, color.b, power)
      this.glows.setXYZW(at + 1, color.r, color.g, color.b, power)
      if (i > 0) {
        this.index.array.set([at - 2, at - 1, at + 1, at - 2, at + 1, at], this.indices)
        this.indices += 6
      }
      this.vertices += 2
    }
  }

  end(): void {
    this.mesh.geometry.setDrawRange(0, this.indices)
    this.mesh.visible = this.indices > 0
    this.positions.needsUpdate = true
    this.glows.needsUpdate = true
    this.index.needsUpdate = true
  }

  dispose(): void {
    scrap(this.mesh)
  }
}
