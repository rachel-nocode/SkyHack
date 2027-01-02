import * as THREE from 'three'
import { TAU } from '../sim/math'
import { air, AIR_UNIFORMS } from './atmosphere'
import { STEADY_LIGHT } from './materials'
import { scrap, shapeFrom } from './shape'

/** From its tip, ahead of the front wheel, to where it has blown away: metres along the bike, around a line this high above the road. */
const FROM = -2.5
const TO = 0.75
const MIDDLE = 0.74
/** Half as wide and as high as it gets. */
const WIDE = 1.16
const HIGH = 1.08
const RINGS = 14
const SIDES = 36

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vFacing;
varying vec3 vToEye;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vFacing = mat3(modelMatrix) * normal;
  vToEye = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * (viewMatrix * world);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
uniform vec3 uTone;
uniform float uPower;
varying vec2 vUv;
varying vec3 vFacing;
varying vec3 vToEye;
void main() {
  float squareOn = abs(dot(normalize(vFacing + vec3(1e-6)), normalize(vToEye)));
  float edge = 1.0 - min(squareOn, 1.0);
  float along = clamp(vUv.y, 0.0, 1.0);
  // Air that is pushed aside runs back over it in streaks.
  float flow = texture2D(uNoise, vec2(vUv.x * 2.0, along * 0.22 - uTime * 1.9)).g * 0.6 + texture2D(uNoise, vec2(vUv.x * 5.0, along * 0.4 - uTime * 3.1)).r * 0.4;
  float streaks = smoothstep(0.5, 0.82, flow);
  float tip = exp(-along * 9.0);
  float left = (1.0 - smoothstep(0.35, 1.0, along)) * smoothstep(0.0, 0.03, along);
  float power = (edge * edge * 0.55 + streaks * (0.35 + edge) + tip * 1.1) * left * uPower;
  gl_FragColor = vec4((uTone + 0.25 * streaks * tip) * power, clamp(power, 0.0, 1.0));
}
`

interface WaveMaterial extends THREE.ShaderMaterial {
  uniforms: typeof air & { uTone: { value: THREE.Color }; uPower: { value: number } }
}

/** A blunt nose, round like the end of an egg, and open at the back. */
function buildNose(): THREE.BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const facing = new THREE.Vector3()
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const t = ring / RINGS
    const along = t * t
    for (let i = 0; i <= SIDES; i += 1) {
      const angle = (i / SIDES) * TAU
      const [x, y] = [Math.cos(angle) * WIDE * t, Math.sin(angle) * HIGH * t]
      position.push(x, MIDDLE + y, FROM + (TO - FROM) * along)
      normal.push(...facing.set((2 * t * Math.cos(angle)) / WIDE, (2 * t * Math.sin(angle)) / HIGH, -1 / (TO - FROM)).normalize().toArray())
      uv.push(i / SIDES, along)
      if (ring === RINGS || i === SIDES) continue
      const at = ring * (SIDES + 1) + i
      index.push(at, at + 1, at + SIDES + 2, at, at + SIDES + 2, at + SIDES + 1)
    }
  }
  return shapeFrom({ position: [position, 3], normal: [normal, 3], uv: [uv, 2] }, index)
}

/** The air that piles up in front of a battering ram. It lies around the bike like the nose of a comet. */
export class BowWave {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, WaveMaterial>

  constructor(tone: THREE.Color) {
    const uniforms = { ...air, uTone: { value: tone }, uPower: { value: 0 } }
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.DoubleSide, ...STEADY_LIGHT }) as WaveMaterial
    this.mesh = new THREE.Mesh(buildNose(), material)
    this.mesh.matrixAutoUpdate = false
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 17
    this.mesh.visible = false
  }

  show(bike: THREE.Matrix4, power: number): void {
    const { mesh } = this
    mesh.visible = power > 0.01
    mesh.material.uniforms.uPower.value = power
    mesh.matrix.copy(bike)
    mesh.matrixWorldNeedsUpdate = true
  }

  dispose(): void {
    scrap(this.mesh)
  }
}
