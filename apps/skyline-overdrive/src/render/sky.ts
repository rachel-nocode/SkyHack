import * as THREE from 'three'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS, FURTHEST, MOODS, setMood, type CloudSheet, type MoodBlend, type MoodId } from './atmosphere'
import { HASH } from './glsl'
import { scrap } from './shape'
import type { Shelf } from './shelf'
import { CLOUDS, foldSky } from './skies'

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
${CLOUDS}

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

void main() {
  vec3 dir = normalize(vDir);
  vec3 c = skyGradient(max(dir, vec3(-1.0, 0.0, -1.0)));
  float clear = 1.0 - uVeil;
  if (uDetail > 0.5) {
    c += stars(dir) * smoothstep(0.55, 1.0, uNight) * clear * smoothstep(0.0, 0.2, dir.y);
    c += aurora(dir) * smoothstep(0.7, 1.0, uNight) * clear;
  }
  vec3 lamp = mix(sun(dir), moon(dir), step(0.5, uNight)) * clear;
  c += lamp * uDetail;
  c = behindClouds(c, dir);
  // Below the horizon the cloud deck takes over. Reflections use this part.
  vec3 deck = mix(uCloudShade, uCloudLit, 0.6);
  c = mix(c, mix(deck, airAlong(dir), 0.35), smoothstep(0.0, -0.12, dir.y));
  c = mix(c, airAlong(dir), uMist);
  c = mix(c, chill(c, SKY_AWAY), uDetail);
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
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private readonly renderer: THREE.WebGLRenderer
  private readonly sheets: Shelf<CloudSheet, ImageBitmap>
  private readonly folded = new Map<CloudSheet, THREE.WebGLRenderTarget>()
  /** Films the sky for reflections, without its stars and its sun. */
  private readonly studio: { generator: THREE.PMREMGenerator; scene: THREE.Scene; material: THREE.ShaderMaterial }
  private readonly reflections = new Map<MoodId, THREE.WebGLRenderTarget>()

  constructor(renderer: THREE.WebGLRenderer, sheets: Shelf<CloudSheet, ImageBitmap>) {
    this.renderer = renderer
    this.sheets = sheets
    const geometry = new THREE.SphereGeometry(1, 40, 24)
    this.mesh = new THREE.Mesh(geometry, skyMaterial(1))
    this.mesh.frustumCulled = false
    // Drawn after everything solid, so hidden sky costs nothing.
    this.mesh.renderOrder = 5
    const material = skyMaterial(0)
    const dome = new THREE.Mesh(geometry, material)
    dome.frustumCulled = false
    this.studio = { generator: new THREE.PMREMGenerator(renderer), scene: new THREE.Scene().add(dome), material }
  }

  private cloudsOf(mood: MoodId): THREE.Texture {
    const { clouds } = MOODS[mood]
    const target = this.folded.get(clouds) ?? foldSky(this.renderer, this.sheets.get(clouds))
    this.folded.set(clouds, target)
    return target.texture
  }

  /** Shows the clouds that go with the light. */
  show({ from, to, t }: MoodBlend): void {
    air.uClouds.value = this.cloudsOf(from)
    air.uCloudsNext.value = this.cloudsOf(to)
    air.uCloudTurn.value = t
  }

  /**
   * A blurred copy of the sky in one mood, for everything that shines. Made the first time it is asked for, which
   * changes the light of the whole world for a moment. So ask before the ride, and set the light again after.
   */
  reflection(mood: MoodId): THREE.Texture {
    let target = this.reflections.get(mood)
    if (!target) {
      setMood(MOODS[mood], MOODS[mood], 0)
      this.show({ from: mood, to: mood, t: 0 })
      target = this.studio.generator.fromScene(this.studio.scene, 0.01, 0.1, 10)
      this.reflections.set(mood, target)
    }
    return target.texture
  }

  /** The same for any other scene, seen from one spot. */
  film(scene: THREE.Scene, position: THREE.Vector3): THREE.WebGLRenderTarget {
    return this.studio.generator.fromScene(scene, 0, 0.1, FURTHEST, { position })
  }

  dispose(): void {
    scrap(this.mesh)
    this.studio.material.dispose()
    this.studio.generator.dispose()
    for (const target of [...this.reflections.values(), ...this.folded.values()]) target.dispose()
  }
}
