import * as THREE from 'three'
import { air } from './atmosphere'
import { STEADY_LIGHT } from './materials'

const VERTEX = /* glsl */ `
attribute vec4 aHeat;
varying vec2 vUv;
varying vec4 vHeat;
void main() {
  vUv = uv;
  vHeat = aHeat;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}
`

const FRAGMENT = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
varying vec2 vUv;
varying vec4 vHeat;
void main() {
  float along = clamp(vUv.y, 0.0, 1.0);
  float across = abs(vUv.x * 2.0 - 1.0);
  float seed = vHeat.w;
  float lick = texture2D(uNoise, vec2(vUv.x * 0.35 + seed, along * 0.55 - uTime * 3.4)).g;
  float body = mix(0.5, 0.05, pow(along, 0.8)) + (lick - 0.5) * 0.5 * along + 0.1 * sin(min(along * 6.0, 1.57));
  float shape = smoothstep(body, body * 0.25, across) * (1.0 - smoothstep(0.55 + lick * 0.4, 1.0, along));
  float core = smoothstep(body * 0.6, 0.0, across) * smoothstep(0.75, 0.0, along);
  // Shock diamonds: the bright beads in a fast exhaust.
  float bead = 0.5 + 0.5 * cos(along * 34.0 - 0.6);
  float beads = bead * bead * bead * core;
  // The middle burns nearly white, with a hint of the flame's own colour.
  vec3 white = mix(vec3(1.0), vHeat.rgb, 0.3);
  vec3 color = mix(vHeat.rgb, vec3(1.0, 0.42, 0.1), smoothstep(0.35, 0.95, along)) * shape * 2.4 + white * (core * 2.6 + beads * 4.0);
  if (shape < 0.004) discard;
  gl_FragColor = vec4(color * shape, shape);
}
`

const turn = new THREE.Matrix4()

/** Jets of fire: blue from the nitro, orange from a truck's pipes. Drawn as crossed sheets so they hold up from any side. */
export class Flames {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly heat: THREE.InstancedBufferAttribute
  private readonly capacity: number
  private count = 0

  constructor(capacity: number) {
    this.capacity = capacity
    // Three sheets around the jet, running along +Z away from the bike.
    const positions: number[] = []
    const uvs: number[] = []
    const index: number[] = []
    for (let sheet = 0; sheet < 3; sheet += 1) {
      const angle = (sheet / 3) * Math.PI
      const x = Math.cos(angle) * 0.5
      const y = Math.sin(angle) * 0.5
      positions.push(-x, -y, 0, x, y, 0, x, y, 1, -x, -y, 1)
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
      const base = sheet * 4
      index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(index)
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aHeat', this.heat)
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, uniforms: { uNoise: air.uNoise, uTime: air.uTime }, ...STEADY_LIGHT,
    })
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 18
  }

  begin(): void {
    this.count = 0
  }

  /** A jet out of `nozzle` in the space of `body`, pointing straight back. */
  add(body: THREE.Matrix4, nozzle: THREE.Vector3, length: number, width: number, color: THREE.Color): void {
    if (this.count >= this.capacity || length < 0.02) return
    turn.makeScale(width, width, length).setPosition(nozzle).premultiply(body)
    this.mesh.setMatrixAt(this.count, turn)
    this.heat.setXYZW(this.count, color.r, color.g, color.b, this.count * 0.37)
    this.count += 1
  }

  end(): void {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.heat.needsUpdate = true
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
