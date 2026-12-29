import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS, MOODS, setMood, type MoodId } from './atmosphere'
import { HASH } from './glsl'

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 clip = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = clip.xyww;
}
`

const SKY_FRAGMENT = /* glsl */ `
varying vec3 vDir;
uniform float uDetail;
${AIR_UNIFORMS}
${HASH}
${AIR_FUNCTIONS}

vec3 stars(vec3 dir) {
  vec3 p = dir * 190.0;
  vec3 cell = floor(p);
  float pick = hash21(cell.xy + cell.z * 57.0);
  vec3 center = vec3(hash21(cell.yz), hash21(cell.zx + 7.0), hash21(cell.xy + 3.0)) * 0.6 + 0.2;
  float d = length(fract(p) - center);
  float twinkle = 0.7 + 0.3 * sin(uTime * 3.0 + pick * 90.0);
  float star = smoothstep(0.16, 0.0, d) * step(0.93, pick) * twinkle;
  vec3 hue = mix(vec3(1.0, 0.82, 0.66), vec3(0.7, 0.84, 1.0), hash21(cell.xz));
  float band = texture2D(uNoise, dir.xz * 0.45 + dir.y * 0.3).a;
  float milky = smoothstep(0.35, 0.0, abs(dot(dir, normalize(vec3(0.7, 0.25, 0.55))))) * smoothstep(0.35, 0.8, band);
  return hue * star * 2.6 + vec3(0.10, 0.12, 0.22) * milky * 0.5;
}

vec3 aurora(vec3 dir) {
  if (dir.y < 0.02) return vec3(0.0);
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float layer = float(i) / 4.0;
    vec2 p = dir.xz / (dir.y + 0.24) * (0.8 + layer * 0.35);
    float wave = textureLod(uNoise, p * 0.09 + vec2(uTime * 0.004, layer * 0.13), 0.0).r;
    float ribbon = smoothstep(0.78, 0.98, wave) * smoothstep(0.02, 0.2, dir.y) * smoothstep(0.85, 0.3, dir.y);
    float rays = 0.55 + 0.45 * textureLod(uNoise, vec2(p.x * 0.9 + uTime * 0.01, 0.3), 0.0).b;
    glow += mix(vec3(0.05, 0.75, 0.55), vec3(0.45, 0.18, 0.75), layer) * ribbon * rays;
  }
  return glow * 0.34;
}

vec3 moon(vec3 dir) {
  float d = acos(clamp(dot(dir, uKeyDir), -1.0, 1.0));
  float radius = 0.062;
  vec3 side = normalize(cross(uKeyDir, vec3(0.0, 1.0, 0.0)));
  vec2 face = vec2(dot(dir, side), dot(dir, cross(side, uKeyDir))) / radius;
  float disc = smoothstep(1.0, 0.965, d / radius);
  float seas = texture2D(uNoise, face * 0.16 + 0.37).a * 0.6 + texture2D(uNoise, face * 0.5).r * 0.25;
  float limb = sqrt(max(0.0, 1.0 - dot(face, face)));
  vec3 surface = vec3(1.0, 0.97, 0.9) * (0.65 + seas * 0.9) * (0.55 + 0.45 * limb) * 1.7;
  float halo = exp(-d * 9.0) * 0.32 + exp(-d * 34.0) * 0.5;
  return surface * disc + vec3(0.5, 0.65, 1.0) * halo * (1.0 - disc);
}

vec3 sun(vec3 dir) {
  float d = acos(clamp(dot(dir, uKeyDir), -1.0, 1.0));
  float disc = smoothstep(0.047, 0.043, d);
  vec3 tone = uKeyColor / max(uKeyColor.r, 0.001);
  return tone * (disc * 26.0 + exp(-d * 26.0) * 2.4 + exp(-d * 6.0) * 0.55);
}

vec4 highCloud(vec3 dir, vec3 base) {
  if (dir.y < 0.015) return vec4(0.0);
  vec2 p = dir.xz / (dir.y + 0.18);
  float drift = uTime * 0.0012;
  float shape = textureLod(uNoise, p * 0.055 + drift, 0.0).a;
  float streak = textureLod(uNoise, p * vec2(0.05, 0.19) + drift * 1.7 + 0.4, 0.0).r;
  float cover = smoothstep(0.52, 0.95, shape * 0.62 + streak * 0.5);
  float toKey = pow(max(dot(dir, uKeyDir), 0.0), 3.0);
  vec3 lit = mix(uCloudShade, uCloudLit, 0.45 + 0.55 * toKey) * (1.0 + toKey * 0.9);
  return vec4(lit, cover * smoothstep(0.015, 0.16, dir.y) * 0.72 * (1.0 - uStorm));
}

/** A far wall of thunderheads along the horizon. */
vec4 farCloud(vec3 dir) {
  float compass = atan(dir.x, -dir.z);
  float h = 0.0;
  h += texture2D(uNoise, vec2(compass * 0.16, 0.13)).a * 0.23;
  h += texture2D(uNoise, vec2(compass * 0.6, dir.y * 0.9 + 0.31)).g * 0.10;
  h += texture2D(uNoise, vec2(compass * 1.9, dir.y * 3.0 + 0.71)).g * 0.035;
  h -= 0.14;
  float body = smoothstep(0.0, 0.018, h - dir.y);
  float depth = clamp((h - dir.y) * 9.0, 0.0, 1.0);
  float facing = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uKeyDir.x, 0.0, uKeyDir.z))), 0.0), 4.0);
  vec3 rim = uCloudLit * (0.8 + facing * 1.3);
  vec3 core = mix(uCloudShade, skyGradient(vec3(dir.x, 0.0, dir.z)), 0.5);
  return vec4(mix(rim, core, depth), body * 0.85);
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 c = skyGradient(max(dir, vec3(-1.0, 0.0, -1.0)));
  float clear = 1.0 - uStorm;
  if (uDetail > 0.5) {
    c += stars(dir) * smoothstep(0.55, 1.0, uNight) * clear * smoothstep(0.0, 0.2, dir.y);
    c += aurora(dir) * smoothstep(0.7, 1.0, uNight) * clear;
  }
  vec4 far = farCloud(dir);
  vec4 high = highCloud(dir, c);
  c = mix(c, high.rgb, high.a);
  vec3 lamp = mix(sun(dir), moon(dir), step(0.5, uNight)) * clear;
  c += lamp * (1.0 - high.a * 0.7) * uDetail;
  c = mix(c, far.rgb, far.a * clear);
  // Below the horizon the cloud deck takes over. Reflections use this part.
  vec3 deck = mix(uCloudShade, uCloudLit, 0.6);
  c = mix(c, mix(deck, airAlong(dir), 0.35), smoothstep(0.0, -0.12, dir.y));
  // Alpha 0: the sky is too far away to streak.
  gl_FragColor = vec4(c, 0.0);
}
`

function skyMaterial(detail: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms: { ...air, uDetail: { value: detail } },
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  })
}

export class Sky {
  readonly mesh: THREE.Mesh
  /** Blurred copies of the sky in each mood, used for reflections. */
  readonly reflections: Record<MoodId, THREE.Texture>
  private readonly targets: THREE.WebGLRenderTarget[] = []

  constructor(renderer: THREE.WebGLRenderer) {
    const geometry = new THREE.SphereGeometry(1, 40, 24)
    this.mesh = new THREE.Mesh(geometry, skyMaterial(1))
    this.mesh.frustumCulled = false
    // Drawn after everything solid, so hidden sky costs nothing.
    this.mesh.renderOrder = 5
    this.reflections = this.capture(renderer, geometry)
  }

  private capture(renderer: THREE.WebGLRenderer, geometry: THREE.SphereGeometry): Record<MoodId, THREE.Texture> {
    const generator = new THREE.PMREMGenerator(renderer)
    const scene = new THREE.Scene()
    const material = skyMaterial(0)
    const dome = new THREE.Mesh(geometry, material)
    dome.frustumCulled = false
    scene.add(dome)
    const shoot = (id: MoodId) => {
      setMood(MOODS[id], MOODS[id], 0)
      const target = generator.fromScene(scene, 0.01, 0.1, 10)
      this.targets.push(target)
      return target.texture
    }
    const reflections = { golden: shoot('golden'), storm: shoot('storm'), night: shoot('night') }
    generator.dispose()
    material.dispose()
    return reflections
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.targets.forEach((target) => target.dispose())
  }
}
