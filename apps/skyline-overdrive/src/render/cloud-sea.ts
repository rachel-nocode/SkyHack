import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS } from './atmosphere'

/**
 * An endless floor of cloud. It is one round sheet that follows the camera, with rings that
 * get wider with distance, pushed up and down by noise so it billows.
 */

const SHAPE = /* glsl */ `
float cloudHeight(vec2 p) {
  vec2 drift = vec2(uTime * 0.9, uTime * 0.35);
  vec2 q = p + drift;
  float broad = texture2D(uNoise, q * 0.00105).a;
  float billow = texture2D(uNoise, q * 0.0034 + 0.17).g;
  float puffs = texture2D(uNoise, q * 0.0105 + 0.41).g;
  float towers = smoothstep(0.52, 0.9, broad);
  return (broad - 0.5) * 16.0 + (billow - 0.5) * 24.0 * (0.55 + towers * 1.3) + (puffs - 0.5) * 7.0;
}
`

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying float vHeight;
${AIR_UNIFORMS}
${SHAPE}
void main() {
  vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
  float reach = length(position.xz);
  vHeight = cloudHeight(p.xz) * smoothstep(3200.0, 900.0, reach);
  p.y += vHeight;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

const FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying float vHeight;
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
${SHAPE}
void main() {
  vec2 p = vWorld.xz;
  float dist = length(vWorld - cameraPosition);
  float e = 2.5 + dist * 0.012;
  float h = cloudHeight(p);
  vec3 n = normalize(vec3(h - cloudHeight(p + vec2(e, 0.0)), e * 0.85, h - cloudHeight(p + vec2(0.0, e))));
  float fluff = texture2D(uNoise, p * 0.031 + uTime * 0.004).g - 0.5;
  float wisp = texture2D(uNoise, p * 0.083 - uTime * 0.006).r - 0.5;
  n = normalize(n + vec3(fluff, 0.0, wisp) * 0.55 * smoothstep(900.0, 60.0, dist));

  float light = dot(n, uKeyDir);
  float wrap = clamp(light * 0.62 + 0.38, 0.0, 1.0);
  float crest = smoothstep(-16.0, 20.0, h + fluff * 6.0);
  vec3 view = normalize(vWorld - cameraPosition);
  // Thin crests glow when the light is behind them.
  float through = pow(max(dot(view, uKeyDir), 0.0), 3.0) * crest;

  vec3 c = mix(uCloudShade, uCloudLit, wrap * (0.35 + crest * 0.75));
  c += uKeyColor * 0.05 * wrap * wrap;
  c += uCloudLit * through * 0.7;

  // At night the hidden city lights the cloud from below.
  float streets = smoothstep(0.55, 0.95, texture2D(uNoise, p * 0.0021 + 0.6).a) * (1.0 - crest * 0.7);
  float blocks = 0.6 + 0.8 * texture2D(uNoise, p * 0.012).b;
  vec3 city = mix(vec3(1.0, 0.45, 0.16), vec3(0.95, 0.2, 0.42), texture2D(uNoise, p * 0.0009).r);
  c += city * streets * blocks * 0.55 * smoothstep(0.6, 1.0, uNight) * (1.0 - uStorm);

  vec3 airColor = airAlong(view);
  float haze = 1.0 - exp(-pow(dist * uFog * 0.9, 1.35));
  c = mix(c, airColor, haze);
  // Melts into the haze at the far edge, and all over while the road dives through it into the storm.
  c = mix(c, airColor, max(smoothstep(1700.0, 3300.0, dist), smoothstep(0.3, 0.95, uStorm)));
  gl_FragColor = vec4(c + uFlash * 0.2, streak(vWorld, cameraPosition));
}
`

function ringSheet(rings: number, spokes: number, inner: number, outer: number): THREE.BufferGeometry {
  const positions: number[] = [0, 0, 0]
  const index: number[] = []
  for (let r = 0; r < rings; r += 1) {
    const radius = inner * Math.pow(outer / inner, r / (rings - 1))
    for (let k = 0; k < spokes; k += 1) {
      const angle = ((k + (r % 2) * 0.5) / spokes) * Math.PI * 2
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
    }
  }
  const at = (r: number, k: number) => 1 + r * spokes + (k % spokes)
  for (let k = 0; k < spokes; k += 1) index.push(0, at(0, k + 1), at(0, k))
  for (let r = 0; r < rings - 1; r += 1) {
    for (let k = 0; k < spokes; k += 1) {
      const shift = r % 2
      index.push(at(r, k), at(r, k + 1), at(r + 1, k + shift))
      index.push(at(r, k + 1), at(r + 1, k + 1 + shift), at(r + 1, k + shift))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  return geometry
}

export class CloudSea {
  readonly mesh: THREE.Mesh

  constructor(level: number, detail: number) {
    const geometry = ringSheet(Math.round(74 * detail), Math.round(150 * detail), 5, 3400)
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: air, side: THREE.DoubleSide, toneMapped: false,
    })
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.position.y = level
  }

  /** Follows in steps, so the sheet's corners do not swim through the noise. */
  follow(camera: THREE.Vector3): void {
    const snap = 6
    this.mesh.position.x = Math.round(camera.x / snap) * snap
    this.mesh.position.z = Math.round(camera.z / snap) * snap
    this.mesh.visible = air.uStorm.value < 0.98
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
