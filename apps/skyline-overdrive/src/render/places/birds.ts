import * as THREE from 'three'
import { Rng } from '../../sim/rng'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from '../atmosphere'
import { Cards } from './cards'

/** Flocks of white birds that wheel over the clouds in the first light of the day. */

const VERTEX = /* glsl */ `
attribute vec4 aHome;
attribute vec4 aWay;
varying vec3 vWorld;
varying float vWing;
uniform float uTime;
void main() {
  // Everyone in a flock flies the same wide circle, a little apart from the rest.
  float turn = uTime * aWay.y + aHome.w;
  vec3 ahead = vec3(-sin(turn), 0.0, cos(turn));
  vec3 aside = vec3(cos(turn), 0.0, sin(turn));
  vec3 middle = aHome.xyz + aside * aWay.x + vec3(0.0, sin(uTime * 0.6 + aWay.w * 40.0) * 1.6, 0.0);
  // A few beats of the wings, and then a glide.
  float resting = smoothstep(-0.2, 0.5, sin(uTime * 0.7 + aWay.w * 60.0));
  float beat = sin(uTime * (8.5 + aWay.w * 2.0) + aWay.w * 90.0) * (1.0 - resting * 0.85);
  float out_ = abs(position.x);
  float lift = out_ * (0.18 + beat * 0.55) - out_ * out_ * 0.22 * (1.0 - beat);
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) + aside * -0.35);
  vWorld = middle + (cross(ahead, up) * position.x * (1.0 - 0.12 * abs(beat)) + ahead * position.z + up * lift) * aWay.z;
  vWing = out_;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`

const FRAGMENT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
varying vec3 vWorld;
varying float vWing;
void main() {
  vec3 toEye = normalize(cameraPosition - vWorld);
  // Thin wings let the sun shine through.
  float through = pow(max(dot(-toEye, uKeyDir), 0.0), 6.0);
  vec3 c = mix(uCloudLit, vec3(1.0), 0.5) * (0.62 + 0.3 * vWing) + uKeyColor * through * 0.3;
  gl_FragColor = vec4(throughAir(c, vWorld, cameraPosition), streak(vWorld, cameraPosition));
}
`

export const birdMaterial = (): THREE.Material => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, side: THREE.DoubleSide })

/** Nose, tail and two bent wings, one wing long to each side. */
function birdShape(): THREE.BufferGeometry {
  const spots = [[0, 0.42], [0, -0.44], [0.4, 0.2], [0.42, -0.1], [1, -0.16], [-0.4, 0.2], [-0.42, -0.1], [-1, -0.16], [0.09, -0.12], [-0.09, -0.12]]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap(([x, z]) => [x, 0, z]), 3))
  geometry.setIndex([0, 2, 3, 0, 3, 8, 2, 4, 3, 0, 5, 6, 0, 6, 9, 5, 7, 6, 0, 8, 1, 0, 1, 9])
  return geometry
}

export class Birds extends Cards {
  private readonly rng = new Rng(77)

  constructor() {
    super(birdShape(), { aHome: 4, aWay: 4 })
  }

  /** `count` birds that circle round `middle`. */
  flock(middle: THREE.Vector3, count: number): void {
    const { rng } = this
    const radius = rng.range(26, 44)
    const start = rng.next() * Math.PI * 2
    const speed = rng.range(0.2, 0.3) * rng.pick([-1, 1])
    for (let i = 0; i < count; i += 1) {
      const row = Math.ceil(i / 2)
      this.add(
        [middle.x + rng.range(-4, 4), middle.y + rng.range(-4, 5), middle.z + rng.range(-4, 4), start - row * 0.075 * Math.sign(speed)],
        [radius + row * 2.1 * (i % 2 ? 1 : -1) * 0.6, speed, rng.range(1.15, 1.6), rng.next()],
      )
    }
  }
}
