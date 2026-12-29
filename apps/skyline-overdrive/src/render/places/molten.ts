import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'

/** Metal so hot that it runs: rivers of it beside the road, streams out of a ladle, slag down a slope. */

const VERTEX = /* glsl */ `
attribute vec2 aSpot;
attribute vec2 aFlow;
varying vec2 vSpot;
varying vec2 vFlow;
varying vec3 vWorld;
void main() {
  vSpot = aSpot;
  vFlow = aFlow;
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
varying vec2 vSpot;
varying vec2 vFlow;
varying vec3 vWorld;
void main() {
  // Metres across and along, sliding with the metal.
  vec2 at = vec2(vSpot.x * vFlow.y, vSpot.y - uTime * vFlow.x);
  float slow = texture2D(uNoise, at * vec2(0.09, 0.03)).g;
  float quick = texture2D(uNoise, at * vec2(0.21, 0.08) + slow * 0.35).r;
  // A dark skin cools on top, most of all along the banks.
  float bank = smoothstep(0.45, 1.0, abs(vSpot.x));
  float skin = smoothstep(0.52, 0.86, slow * 0.55 + quick * 0.4 + bank * 0.45);
  vec3 hot = mix(vec3(1.0, 0.30, 0.03) * 3.2, vec3(1.0, 0.68, 0.26) * 6.5, smoothstep(0.7, 0.2, slow * 0.6 + quick * 0.4));
  vec3 c = mix(hot, vec3(0.75, 0.07, 0.01) * 0.9, skin);
  gl_FragColor = vec4(throughAir(c, vWorld, cameraPosition), streak(vWorld, cameraPosition));
}
`

export const moltenMaterial = (): THREE.Material =>
  new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, side: THREE.DoubleSide, toneMapped: false })

/** How much slower the pattern changes along a stream than along a river. */
const THREAD = 0.3

export class Molten {
  private readonly positions: number[] = []
  private readonly spots: number[] = []
  private readonly flows: number[] = []
  private readonly index: number[] = []

  get count(): number {
    return this.index.length
  }

  /** A river between two banks. `speed` is in metres a second. */
  river(left: readonly THREE.Vector3[], right: readonly THREE.Vector3[], speed: number): void {
    this.sheet(left.map((point, i) => [point, right[i]]), (t) => t * 2 - 1, speed, left[0].distanceTo(right[0]) / 2)
  }

  /** A stream through the air, thinner as it falls faster. */
  pour(path: readonly THREE.Vector3[], radius: (t: number) => number, speed: number): void {
    const around = 7
    const rows = path.map((point, i) => Array.from({ length: around + 1 }, (_, k) => {
      const angle = (k / around) * Math.PI * 2
      const r = radius(i / (path.length - 1))
      return point.clone().add(new THREE.Vector3(Math.cos(angle) * r, 0, Math.sin(angle) * r))
    }))
    // Falling metal has no banks to cool on, and is drawn out into long threads.
    this.sheet(rows, (t) => Math.abs(t - 0.5) * 0.8, speed * THREAD, 9, THREAD)
  }

  private sheet(rows: THREE.Vector3[][], across: (t: number) => number, speed: number, reach: number, stretch = 1): void {
    const width = rows[0].length
    const base = this.positions.length / 3
    let along = base * 0.37
    rows.forEach((row, i) => {
      if (i > 0) along += row[0].distanceTo(rows[i - 1][0]) * stretch
      row.forEach((point, j) => {
        this.positions.push(point.x, point.y, point.z)
        this.spots.push(across(j / (width - 1)), along)
        this.flows.push(speed, reach)
        if (i === 0 || j === 0) return
        const a = base + i * width + j
        this.index.push(a, a - 1, a - width - 1, a, a - width - 1, a - width)
      })
    })
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('aSpot', new THREE.Float32BufferAttribute(this.spots, 2))
    geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(this.flows, 2))
    geometry.setIndex(this.index)
    return geometry
  }
}
