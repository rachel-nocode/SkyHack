import * as THREE from 'three'
import { withAir } from './atmosphere'

const POINTS = 13
const SPACING = 0.085

const along = new THREE.Vector3()
const point = new THREE.Vector3()
const across = new THREE.Vector3()

/** Scarves and coat tails: ribbons that ripple in the wind behind a rider. */
export class Streamers {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly tails: number
  private readonly positions: THREE.BufferAttribute
  /** Where the cloth pointed a moment ago, so it lags behind turns. */
  private readonly drag = new THREE.Vector3(0, 0, 1)

  constructor(color: string, tails: number) {
    this.tails = tails
    const geometry = new THREE.BufferGeometry()
    this.positions = new THREE.BufferAttribute(new Float32Array(tails * POINTS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', this.positions)
    const index: number[] = []
    for (let tail = 0; tail < tails; tail += 1) {
      for (let i = 0; i < POINTS - 1; i += 1) {
        const a = (tail * POINTS + i) * 2
        index.push(a, a + 1, a + 3, a, a + 3, a + 2)
      }
    }
    geometry.setIndex(index)
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide, flatShading: true })
    this.mesh = new THREE.Mesh(geometry, withAir(material, { key: 'cloth', motion: 0 }))
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
  }

  /** `wind` points the way the cloth should stream, and is longer the faster the air. */
  update(knot: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, wind: THREE.Vector3, time: number, dt: number): void {
    this.drag.lerp(wind, 1 - Math.exp(-9 * dt))
    const strength = Math.min(1, this.drag.length())
    for (let tail = 0; tail < this.tails; tail += 1) {
      // A single scarf flies off to one side, so it does not hide the number on the rider's back.
      const side = this.tails === 1 ? 1.2 : tail * 2 - 1
      point.copy(knot).addScaledVector(right, side * 0.05).addScaledVector(this.drag, 0.02)
      for (let i = 0; i < POINTS; i += 1) {
        const t = i / (POINTS - 1)
        const ripple = Math.sin(time * 17 - i * 0.95 + tail * 2.1)
        const slow = Math.sin(time * 6.1 - i * 0.42 + tail * 1.3)
        along.copy(this.drag).normalize()
        along.addScaledVector(up, (ripple * 0.34 + slow * 0.22) * t * strength - (1 - strength) * 1.6 + 0.08)
        along.addScaledVector(right, side * 0.16 + (ripple * 0.12 + slow * 0.25) * t).normalize()
        if (i > 0) point.addScaledVector(along, SPACING * (this.tails === 1 ? 1 : 1.25))
        // The cloth twists as it ripples, so it catches the light.
        across.copy(up).multiplyScalar(0.75).addScaledVector(right, 0.5 + slow * 0.6).normalize()
        const width = (0.062 - t * 0.022) * (i === 0 ? 0.55 : 1)
        const at = (tail * POINTS + i) * 2
        this.positions.setXYZ(at, point.x + across.x * width, point.y + across.y * width, point.z + across.z * width)
        this.positions.setXYZ(at + 1, point.x - across.x * width, point.y - across.y * width, point.z - across.z * width)
      }
    }
    this.positions.needsUpdate = true
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
