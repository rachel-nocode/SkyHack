import * as THREE from 'three'
import { createFrame } from '../sim/track'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from './atmosphere'
import { onScreen } from './ribbon'
import { scrap } from './shape'

/**
 * Sparks, smoke, flashes and chips. They live in road space (s along, x across, h above),
 * so bouncing off the tarmac is one comparison, however the road bends.
 */

export type ParticleKind = 'spark' | 'puff' | 'ring' | 'star' | 'chip' | 'glow'
const KINDS: readonly ParticleKind[] = ['spark', 'puff', 'ring', 'star', 'chip', 'glow']

export interface Particle {
  kind: ParticleKind
  s: number
  x: number
  h: number
  vs?: number
  vx?: number
  vh?: number
  life: number
  size: number
  /** Size change in metres a second. */
  grow?: number
  gravity?: number
  drag?: number
  /** Share of falling speed kept when it hits the road. Below zero passes through. */
  bounce?: number
  color: THREE.Color
  /** Brightness. Above 1 glows. */
  power?: number
  /** 0 adds light, 1 covers what is behind it. */
  cover?: number
  /** Seconds of travel drawn as a streak. */
  streak?: number
}

/** Where each number sits inside one particle's slice of the array. */
const F = {
  S: 0, X: 1, H: 2, VS: 3, VX: 4, VH: 5, Age: 6, Life: 7, Size: 8, Grow: 9, Gravity: 10, Drag: 11, Bounce: 12, Kind: 13,
  R: 14, G: 15, B: 16, Cover: 17, Streak: 18, Seed: 19,
} as const
const STRIDE = 20
/** Height given to anything with nothing but air below it. */
const NO_ROAD = 1000

const VERTEX = /* glsl */ `
uniform float uPixel;
attribute vec4 aPlace;
attribute vec4 aMotion;
attribute vec4 aTone;
attribute vec3 aAge;
varying vec2 vUv;
varying vec4 vTone;
varying vec2 vAge;
varying vec3 vWorld;
varying float vClear;
flat varying int vKind;
void main() {
  vKind = int(aMotion.w + 0.5);
  vUv = position.xy * 2.0;
  vTone = aTone;
  vAge = aAge.xy;
  vec3 eye = cameraPosition - aPlace.xyz;
  float dist = length(eye);
  vec3 toEye = eye / max(dist, 0.001);
  float stretch = length(aMotion.xyz);
  vec3 along;
  vec3 across;
  float reach = aPlace.w;
  if (stretch > 0.0001) {
    along = aMotion.xyz / stretch;
    across = normalize(cross(along, toEye) + vec3(1e-5));
    reach += stretch;
  } else {
    float turn = aAge.y * 6.283 + (vKind == 4 ? aAge.x * 14.0 : aAge.x * 0.9 * (aAge.y - 0.5));
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toEye) + vec3(1e-5));
    vec3 up = cross(toEye, right);
    if (vKind == 2 || vKind == 3) turn = aAge.y;
    along = up * cos(turn) + right * sin(turn);
    across = right * cos(turn) - up * sin(turn);
  }
  // Thin things stay a few pixels wide. They fade instead.
  float width = max(aPlace.w, dist * uPixel * 3.5);
  vTone.rgb *= mix(1.0, aPlace.w / width, step(0.0001, stretch));
  if (vKind == 4) along *= cos(aAge.x * 19.0 + aAge.y * 6.0);
  vec3 world = aPlace.xyz + along * position.y * reach + across * position.x * width;
  if (stretch > 0.0001) world -= along * stretch * 0.5;
  vWorld = world;
  // Clouds of light and smoke thin out where they meet the road, or it would slice them off in a line.
  bool soft = vKind != 0 && vKind != 4;
  vClear = soft ? (aAge.z + world.y - aPlace.y) / max(aPlace.w * 0.28, 0.05) : 1.0;
  gl_Position = projectionMatrix * (viewMatrix * vec4(world, 1.0));
  // Nothing should fill the lens at point-blank range. A cloud of fire thins out as soon as the camera is inside it, or riding through would flash.
  vTone *= smoothstep(0.25, 1.3, soft ? dist / max(aPlace.w, 1.0) : dist);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
varying vec2 vUv;
varying vec4 vTone;
varying vec2 vAge;
varying vec3 vWorld;
varying float vClear;
flat varying int vKind;
const vec3 SOOT = vec3(0.1, 0.085, 0.075);
void main() {
  float left = 1.0 - vAge.x;
  float r = length(vUv);
  float shape = 0.0;
  vec3 light = vTone.rgb;
  float cover = 0.0;
  if (vKind == 0) {
    float line = exp(-vUv.x * vUv.x * 5.0) * smoothstep(1.0, 0.5, abs(vUv.y));
    shape = line * (0.35 + 0.65 * smoothstep(-1.0, 1.0, vUv.y)) * min(1.0, left * 2.5);
    // Sparks cool from white through orange to red.
    light *= mix(vec3(1.0, 0.32, 0.08), vec3(1.0), smoothstep(0.15, 0.9, left));
    // The bright part hides the rushing road, so the lens cannot smear the two together into dots.
    cover = min(1.0, max(light.r, max(light.g, light.b)) * shape * 1.6);
  } else if (vKind == 1) {
    vec2 turn = vUv * 0.34 + vAge.y * 7.0;
    float billow = texture2D(uNoise, turn + vAge.x * 0.05).g * 0.7 + texture2D(uNoise, turn * 2.3).r * 0.3;
    float body = smoothstep(1.0, 0.1, r + (0.62 - billow) * 0.85);
    shape = body * left * smoothstep(0.0, 0.08, vAge.x);
    float top = clamp(vUv.y * 0.4 + billow * 0.75, 0.0, 1.0);
    vec3 sky = mix(uCloudShade, uCloudLit, top) + uLampTone * 0.25 * uNight * top;
    // Fire starts white hot, burns down to red, and leaves smoke behind.
    float fire = smoothstep(1.0, 4.0, max(light.r, light.g));
    float burning = smoothstep(0.34, 0.78, billow) * left * left;
    vec3 flame = light * mix(vec3(1.0, 0.16, 0.02), vec3(1.0), burning) * (0.06 + burning);
    light = mix(light * sky, flame + SOOT * sky, fire);
    cover = vTone.a * shape;
  } else if (vKind == 2) {
    float edge = abs(r - 0.86);
    shape = (smoothstep(0.1 * left + 0.02, 0.0, edge) * 0.8 + smoothstep(0.86, 0.6, r) * smoothstep(0.3, 0.86, r) * 0.1) * left * left;
  } else if (vKind == 3) {
    float cross = max(0.0, 1.0 - abs(vUv.x) * 11.0 * (0.3 + abs(vUv.y))) + max(0.0, 1.0 - abs(vUv.y) * 11.0 * (0.3 + abs(vUv.x)));
    shape = (exp(-r * r * 9.0) * 1.4 + cross * smoothstep(1.0, 0.1, r)) * left;
  } else if (vKind == 4) {
    shape = step(max(abs(vUv.x), abs(vUv.y)), 0.92) * min(1.0, left * 4.0);
    light *= 0.35 + 0.9 * abs(sin(vAge.x * 19.0 + vAge.y * 6.0));
    cover = shape * vTone.a;
  } else {
    shape = pow(max(0.0, 1.0 - r), 2.2) * left;
  }
  float clear = clamp(vClear, 0.0, 1.0);
  shape *= clear;
  cover *= clear;
  if (shape <= 0.002) discard;
  vec3 color = hazed(light, vWorld, cameraPosition);
  // Glowing things add light, smoke and chips cover what is behind them. Both fit one kind of blending.
  gl_FragColor = vec4(vKind == 1 || vKind == 4 ? color * cover : light * shape, cover);
}
`

const frame = createFrame()

/** Particles drawn in one go. `sharp` ones never streak, not even at their soft edges, or thin sparks break up into dots. */
class Pool {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private readonly data: Float32Array
  private readonly capacity: number
  private live = 0
  private next = 0
  private readonly place: THREE.InstancedBufferAttribute
  private readonly motion: THREE.InstancedBufferAttribute
  private readonly tone: THREE.InstancedBufferAttribute
  private readonly age: THREE.InstancedBufferAttribute

  constructor(capacity: number, sharp: boolean) {
    this.capacity = capacity
    this.data = new Float32Array(capacity * STRIDE)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const attribute = (name: string, size: number) => {
      const made = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(name, made)
      return made
    }
    this.place = attribute('aPlace', 4)
    this.motion = attribute('aMotion', 4)
    this.tone = attribute('aTone', 4)
    this.age = attribute('aAge', 3)
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, transparent: true, depthWrite: false, toneMapped: false,
      side: THREE.DoubleSide, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.ReverseSubtractEquation, blendSrcAlpha: sharp ? THREE.OneFactor : THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    })
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 20
  }

  spawn(particle: Particle): void {
    const { capacity, data } = this
    // When full, the oldest slot is reused.
    const slot = this.live < capacity ? this.live : this.next
    if (this.live < capacity) this.live += 1
    else this.next = (this.next + 1) % capacity
    const { color, power = 1 } = particle
    data.set([
      particle.s, particle.x, particle.h, particle.vs ?? 0, particle.vx ?? 0, particle.vh ?? 0, 0, particle.life,
      particle.size, particle.grow ?? 0, particle.gravity ?? 0, particle.drag ?? 0, particle.bounce ?? -1,
      KINDS.indexOf(particle.kind), color.r * power, color.g * power, color.b * power, particle.cover ?? 0, particle.streak ?? 0, Math.random(),
    ], slot * STRIDE)
  }

  update(dt: number, travel: THREE.Vector3): void {
    const { data } = this
    for (let i = this.live - 1; i >= 0; i -= 1) {
      const at = i * STRIDE
      data[at + F.Age] += dt
      if (data[at + F.Age] >= data[at + F.Life]) {
        this.live -= 1
        data.copyWithin(at, this.live * STRIDE, (this.live + 1) * STRIDE)
        continue
      }
      this.move(at, dt)
    }
    for (let i = 0; i < this.live; i += 1) this.write(i, travel)
    this.mesh.geometry.instanceCount = this.live
    this.mesh.visible = this.live > 0
    for (const attribute of [this.place, this.motion, this.tone, this.age]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, this.live * attribute.itemSize)
      attribute.needsUpdate = true
    }
  }

  private move(at: number, dt: number): void {
    const { data } = this
    const slow = Math.exp(-data[at + F.Drag] * dt)
    data[at + F.VS] *= slow
    data[at + F.VX] *= slow
    data[at + F.VH] = data[at + F.VH] * slow - data[at + F.Gravity] * dt
    data[at + F.S] += data[at + F.VS] * dt
    data[at + F.X] += data[at + F.VX] * dt
    data[at + F.H] += data[at + F.VH] * dt
    data[at + F.Size] = Math.max(0.001, data[at + F.Size] + data[at + F.Grow] * dt)
    const bounce = data[at + F.Bounce]
    if (bounce < 0 || data[at + F.H] > 0.02 || onScreen.track.overGap(data[at + F.S])) return
    data[at + F.H] = 0.02
    if (data[at + F.VH] < 0) data[at + F.VH] *= -bounce
    data[at + F.VS] *= 0.86
    data[at + F.VX] *= 0.86
  }

  private write(i: number, travel: THREE.Vector3): void {
    const { data } = this
    const at = i * STRIDE
    const { position: p, right: r, up: u, forward: f } = onScreen.track.frameAt(data[at + F.S], frame)
    const x = data[at + F.X]
    const h = data[at + F.H]
    this.place.setXYZW(i, p.x + r.x * x + u.x * h, p.y + r.y * x + u.y * h, p.z + r.z * x + u.z * h, data[at + F.Size])
    const streak = data[at + F.Streak]
    const vs = data[at + F.VS]
    const vx = data[at + F.VX]
    const vh = data[at + F.VH]
    this.motion.setXYZW(
      i, (f.x * vs + r.x * vx + u.x * vh - travel.x) * streak, (f.y * vs + r.y * vx + u.y * vh - travel.y) * streak,
      (f.z * vs + r.z * vx + u.z * vh - travel.z) * streak, data[at + F.Kind],
    )
    this.tone.setXYZW(i, data[at + F.R], data[at + F.G], data[at + F.B], data[at + F.Cover])
    this.age.setXYZ(i, data[at + F.Age] / data[at + F.Life], data[at + F.Seed], onScreen.track.overGap(data[at + F.S]) ? NO_ROAD : h)
  }

  clear(): void {
    this.live = 0
    this.next = 0
  }

  dispose(): void {
    scrap(this.mesh)
  }
}

/** Drawn on top of all the smoke. */
const CRISP: ReadonlySet<ParticleKind> = new Set(['spark', 'chip'])

export class Particles {
  readonly group = new THREE.Group()
  private readonly crisp: Pool
  private readonly soft: Pool

  constructor(capacity: number) {
    this.crisp = new Pool(Math.round(capacity * 0.7), true)
    this.soft = new Pool(Math.round(capacity * 0.3), false)
    this.group.add(this.soft.mesh, this.crisp.mesh)
  }

  private get pools(): readonly Pool[] {
    return [this.crisp, this.soft]
  }

  spawn(particle: Particle): void {
    const pool = CRISP.has(particle.kind) ? this.crisp : this.soft
    pool.spawn(particle)
  }

  /** `travel` is the camera's own speed, so streaks show how fast things pass the lens. */
  update(dt: number, travel: THREE.Vector3): void {
    for (const pool of this.pools) pool.update(dt, travel)
  }

  clear(): void {
    for (const pool of this.pools) pool.clear()
  }

  dispose(): void {
    for (const pool of this.pools) pool.dispose()
  }
}
