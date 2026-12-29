import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from './atmosphere'

const VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uFall;
uniform vec3 uTravel;
uniform vec3 uBox;
uniform float uShutter;
uniform float uThick;
uniform float uClock;
uniform float uPower;
uniform float uNear;
varying vec2 vUv;
varying float vFade;
varying vec3 vWorld;
void main() {
  // Drops are fixed in the world and wrap round, so the box of rain follows the camera for free.
  vec3 at = aSeed.xyz * uBox + uFall * uClock * (0.85 + aSeed.w * 0.3);
  vec3 near = mod(at - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 world = cameraPosition + near;
  vec3 trail = (uFall - uTravel) * uShutter * (0.7 + aSeed.w * 0.6);
  float dist = length(near);
  vec3 across = normalize(cross(trail, -near) + vec3(1e-5));
  float width = max(uThick, dist * 0.0012);
  world += trail * position.y + across * position.x * width;
  vWorld = world;
  vUv = position.xy * 2.0;
  float edge = 1.0 - smoothstep(0.34, 0.5, max(abs(near.x / uBox.x), abs(near.z / uBox.z)));
  vFade = uPower * edge * smoothstep(uNear * 0.3, uNear, dist) * (uThick / width);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
uniform vec3 uTone;
varying vec2 vUv;
varying float vFade;
varying vec3 vWorld;
void main() {
  // Edge samples can fall outside a very thin line, so never let this go below zero.
  float line = max(0.0, 1.0 - vUv.x * vUv.x) * smoothstep(1.0, 0.3, abs(vUv.y));
  float shine = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 toLamp = uLamps[i].xyz - vWorld;
    shine += uLamps[i].w * 0.05 / (dot(toLamp, toLamp) + 8.0);
  }
  vec3 color = (uTone * skyGradient(vec3(0.0, 0.25, -1.0)) * 1.6 + uFlash * 0.4) * shine;
  gl_FragColor = vec4(color, 0.0) * line * vFade;
}
`

export interface StreakOptions {
  count: number
  /** Size of the box around the camera that the streaks fill, in metres. */
  box: [number, number, number]
  /** Speed of the drops through the world. */
  fall: [number, number, number]
  thick: number
  /** Seconds of travel each streak covers. */
  shutter: number
  /** Streaks closer than this fade out, or they would cross the lens like scratches. */
  near: number
  tone: string
}

/** Thousands of fine lines around the camera. Used for rain, and for specks in the air at speed. */
export class Streaks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>

  constructor({ count, box, fall, thick, shutter, near, tone }: StreakOptions) {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4))
    geometry.instanceCount = count
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: {
        ...air,
        uFall: { value: new THREE.Vector3(...fall) }, uTravel: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) },
        uShutter: { value: shutter }, uThick: { value: thick }, uNear: { value: near }, uClock: { value: 0 }, uPower: { value: 0 }, uTone: { value: new THREE.Color(tone) },
      },
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 21
  }

  /** `travel` is how fast the camera itself is moving. */
  update(travel: THREE.Vector3, power: number, dt: number): void {
    const { uniforms } = this.mesh.material
    uniforms.uTravel.value.copy(travel)
    uniforms.uPower.value = power
    uniforms.uClock.value += dt
    this.mesh.visible = power > 0.01
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
