import * as THREE from 'three'
import { TILE_NOISE } from './glsl'

/**
 * Textures are painted by the graphics card at start-up instead of being downloaded.
 * That keeps the game tiny, sharp, original and playable offline.
 */

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

export class FullscreenPass {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))

  constructor() {
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  render(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(this.scene, this.camera)
  }

  /** Has the graphics card build this material's program, without waiting for it. */
  compile(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material
    renderer.setRenderTarget(target)
    renderer.compile(this.scene, this.camera)
  }

  dispose(): void {
    this.quad.geometry.dispose()
  }
}

export function screenMaterial(
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform> = {},
  extra: THREE.ShaderMaterialParameters = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
  })
}

export interface BakedTextures {
  /** r: soft billows, g: cotton puffs, b: fine grain, a: broad shapes. */
  noise: THREE.Texture
  /** rg: surface tilt, b: roughness, a: brightness. */
  asphalt: THREE.Texture
  /** rg: surface tilt, b: roughness, a: brightness. */
  concrete: THREE.Texture
  dispose: () => void
}

/** Turns a height function into tilt, so light catches every bump. */
const surfaceBake = (body: string) => /* glsl */ `
  ${TILE_NOISE}
  varying vec2 vUv;
  uniform float uTexel;
  ${body}
  void main() {
    float h = height(vUv);
    float hx = height(vUv + vec2(uTexel, 0.0));
    float hy = height(vUv + vec2(0.0, uTexel));
    vec2 tilt = clamp(vec2(h - hx, h - hy) * RELIEF, -1.0, 1.0);
    vec2 look = finish(vUv, h);
    gl_FragColor = vec4(tilt * 0.5 + 0.5, look);
  }
`

const NOISE = /* glsl */ `
  ${TILE_NOISE}
  varying vec2 vUv;
  void main() {
    float billow = 1.0 - abs(tileFbm(vUv, 4.0, 6, 1.0)) * 2.6;
    float puffs = tilePuffs(vUv, 6.0, 2.0);
    float grain = tileFbm(vUv, 32.0, 4, 5.0) * 0.9 + 0.5;
    float broad = tileFbm(vUv, 3.0, 4, 9.0) * 1.1 + 0.5;
    gl_FragColor = clamp(vec4(billow, puffs, grain, broad), 0.0, 1.0);
  }
`

/** Rolled gravel in dark binder. No cracks: at speed they turn into black scribbles. */
const ASPHALT = surfaceBake(/* glsl */ `
  #define RELIEF 5.5
  float height(vec2 uv) {
    vec2 big = tileStones(uv * 150.0, 150.0, 3.0);
    vec2 small = tileStones(uv * 300.0, 300.0, 5.0);
    return (1.0 - big.x) * (0.55 + big.y * 0.45) * 0.10 + (1.0 - small.x) * 0.05 + tileFbm(uv, 40.0, 3, 11.0) * 0.05;
  }
  vec2 finish(vec2 uv, float h) {
    vec2 big = tileStones(uv * 150.0, 150.0, 3.0);
    vec2 small = tileStones(uv * 300.0, 300.0, 5.0);
    float blotch = tileFbm(uv, 3.0, 4, 51.0);
    float stone = smoothstep(0.62, 0.2, big.x) * step(0.45, big.y) * big.y;
    float chip = smoothstep(0.6, 0.25, small.x) * step(0.6, small.y) * small.y;
    float rough = 0.84 + blotch * 0.12 - stone * 0.22 - chip * 0.10;
    float bright = 0.40 + blotch * 0.18 + stone * 0.34 + chip * 0.22;
    return clamp(vec2(rough, bright), 0.0, 1.0);
  }
`)

const CONCRETE = surfaceBake(/* glsl */ `
  #define RELIEF 7.0
  float pits(vec2 uv) { return smoothstep(0.16, 0.05, tileCells(uv * 34.0, 34.0, 8.0)); }
  float height(vec2 uv) { return tileFbm(uv, 10.0, 5, 4.0) * 0.12 - pits(uv) * 0.05; }
  vec2 finish(vec2 uv, float h) {
    float stain = tileFbm(uv * vec2(1.0, 1.0), 4.0, 5, 14.0);
    float drip = tileFbm(vec2(uv.x, uv.y * 0.25), 16.0, 3, 24.0);
    float rough = 0.82 + stain * 0.12;
    float bright = 0.58 + stain * 0.3 + drip * 0.16 - pits(uv) * 0.12;
    return clamp(vec2(rough, bright), 0.0, 1.0);
  }
`)

export function bakeTextures(renderer: THREE.WebGLRenderer, size: number): BakedTextures {
  const pass = new FullscreenPass()
  const targets: THREE.WebGLRenderTarget[] = []
  const paint = (fragment: string, resolution: number): THREE.Texture => {
    const target = new THREE.WebGLRenderTarget(resolution, resolution, {
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    })
    const material = screenMaterial(fragment, { uTexel: { value: 1 / resolution } })
    pass.render(renderer, material, target)
    material.dispose()
    targets.push(target)
    return target.texture
  }
  const textures = {
    noise: paint(NOISE, 512),
    asphalt: paint(ASPHALT, size),
    concrete: paint(CONCRETE, size / 2),
  }
  renderer.setRenderTarget(null)
  pass.dispose()
  return { ...textures, dispose: () => targets.forEach((target) => target.dispose()) }
}
