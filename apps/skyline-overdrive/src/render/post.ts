import * as THREE from 'three'
import { air, HELD_SHARP } from './atmosphere'
import { FullscreenPass, screenMaterial } from './bake'
import { Iris, IRIS } from './iris'
import type { Quality } from './quality'

/**
 * The camera lens. The world is drawn in high dynamic range, then this adds the glow,
 * the streaks of speed, the light shafts, the film response and the colour grade.
 *
 * The alpha channel of the scene holds how far each pixel should streak, so the road
 * smears while the riders you are racing against stay sharp. Below zero means never.
 */

export interface Lens {
  exposure: number
  bloom: number
  /** Sun or moon on screen (0 to 1), and how strong its shafts are. */
  light: THREE.Vector3
  /** The point the world rushes out of, in screen space. */
  focus: THREE.Vector2
  /** 0 to 1. Colour fringes and vignette grow with it. */
  rush: number
  hurt: number
  flash: number
  /** 1 is full colour. Drops for slow-motion moments. */
  saturation: number
  tint: THREE.Color
  /** 1 on the start screen: a cold grey world, in which only the heart and what it shines on have any colour. 0 is off. */
  cold: number
  /** Where that heart is on screen (0 to 1), how far its light reaches, and how far the colours have come back from there. In screen heights. */
  heart: THREE.Vector4
  /** Seconds that somebody has been watching. The world's own clock slows down in overdrive and stands still in a pause. This one never does. */
  watched: number
}

export function createLens(): Lens {
  return {
    exposure: 1, bloom: 0.55, light: new THREE.Vector3(0.5, 0.5, 0), focus: new THREE.Vector2(0.5, 0.55),
    rush: 0, hurt: 0, flash: 0, saturation: 1, tint: new THREE.Color('#ffffff'), cold: 0, heart: new THREE.Vector4(0.5, 0.5, 0, 0),
    watched: 0,
  }
}

/**
 * One sum gone wrong in any shader leaves a pixel that is not a number. Phones draw it as a black dash and
 * the glow around it as a white blaze. The check reads the raw bits, because graphics compilers assume
 * that broken numbers never happen and throw ordinary checks away. Nothing healthy is brighter than 1000.
 */
const BROKEN = /* glsl */ `
bool broken(vec3 c) { return any(greaterThan(floatBitsToUint(c) & uvec3(0x7fffffffu), uvec3(0x447a0000u))); }
`

const DOWNSAMPLE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom;
uniform vec2 uTexel;
uniform float uFirst;
${BROKEN}
vec3 grab(vec2 offset) {
  vec3 c = texture2D(uFrom, vUv + offset * uTexel).rgb;
  return broken(c) ? vec3(0.0) : min(c, vec3(60.0));
}
float weigh(vec3 c) { return mix(1.0, 1.0 / (1.0 + max(c.r, max(c.g, c.b))), uFirst); }
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  // Thirteen taps in five overlapping boxes: smooth, and no shimmer from tiny bright dots.
  vec3 a = grab(vec2(-2.0, 2.0)), b = grab(vec2(0.0, 2.0)), c = grab(vec2(2.0, 2.0));
  vec3 d = grab(vec2(-2.0, 0.0)), e = grab(vec2(0.0)), f = grab(vec2(2.0, 0.0));
  vec3 g = grab(vec2(-2.0, -2.0)), h = grab(vec2(0.0, -2.0)), i = grab(vec2(2.0, -2.0));
  vec3 j = grab(vec2(-1.0, 1.0)), k = grab(vec2(1.0, 1.0)), l = grab(vec2(-1.0, -1.0)), m = grab(vec2(1.0, -1.0));
  vec3 boxes[5];
  boxes[0] = (j + k + l + m) * 0.25;
  boxes[1] = (a + b + d + e) * 0.25;
  boxes[2] = (b + c + e + f) * 0.25;
  boxes[3] = (d + e + g + h) * 0.25;
  boxes[4] = (e + f + h + i) * 0.25;
  for (int n = 0; n < 5; n++) {
    float w = (n == 0 ? 0.5 : 0.125) * weigh(boxes[n]);
    sum += boxes[n] * w;
    total += w;
  }
  vec3 color = sum / total;
  if (uFirst > 0.5) {
    float peak = max(color.r, max(color.g, color.b));
    float knee = clamp(peak - 0.75, 0.0, 1.0);
    color *= max(knee * knee * 0.5, peak - 1.25) / max(peak, 1e-4);
  }
  gl_FragColor = vec4(color, 1.0);
}
`

const UPSAMPLE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec3 sum = texture2D(uFrom, vUv).rgb * 4.0;
  sum += (texture2D(uFrom, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(uFrom, vUv - vec2(uTexel.x, 0.0)).rgb
    + texture2D(uFrom, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(uFrom, vUv - vec2(0.0, uTexel.y)).rgb) * 2.0;
  sum += texture2D(uFrom, vUv + uTexel).rgb + texture2D(uFrom, vUv - uTexel).rgb
    + texture2D(uFrom, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(uFrom, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  gl_FragColor = vec4(sum / 16.0 * uGain, 1.0);
}
`

/** Fixed grain that covers every shade within any three by three pixels, so a small blur wipes it out. */
const GRAIN = /* glsl */ `
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`

const SHAFTS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom;
uniform vec3 uLight;
uniform float uAspect;
${GRAIN}
void main() {
  vec2 ray = (uLight.xy - vUv) * 0.82;
  float jitter = grain(gl_FragCoord.xy);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 24; i++) {
    float t = (float(i) + jitter) / 24.0;
    vec2 at = vUv + ray * t;
    float near = smoothstep(0.42, 0.0, length((at - uLight.xy) * vec2(uAspect, 1.0)));
    sum += min(texture2D(uFrom, at).rgb, vec3(6.0)) * near * (1.0 - t * 0.55);
  }
  gl_FragColor = vec4(sum / 24.0 * uLight.z, 1.0);
}
`

const STREAK = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uFocus;
uniform float uAspect;
uniform float uRushed;
uniform float uClock;
${BROKEN}
${GRAIN}
/** One exact pixel. A soft look would mix sharp things with the road beside them, and smear them after all. */
vec4 look(vec2 at) {
  ivec2 size = textureSize(uScene, 0);
  vec4 c = texelFetch(uScene, clamp(ivec2(at * vec2(size)), ivec2(0), size - 1), 0);
  return broken(c.rgb) ? vec4(0.0) : c;
}
/** Fills a broken pixel from the healthy ones above and below it. */
vec4 mend(vec2 at) {
  float row = 1.0 / float(textureSize(uScene, 0).y);
  vec4 sum = vec4(0.0);
  float healthy = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec4 c = texture2D(uScene, at + vec2(0.0, float(i) * row));
    if (broken(c.rgb)) continue;
    sum += c;
    healthy += 1.0;
  }
  return sum / max(healthy, 1.0);
}
void main() {
  vec2 ray = vUv - uFocus;
  float edge = dot(ray * vec2(uAspect, 1.0), ray * vec2(uAspect, 1.0));
  vec4 here = texture2D(uScene, vUv);
  if (broken(here.rgb)) here = mend(vUv);
  float reach = max(0.0, min(here.a, 0.30) + edge * uRushed * 0.012 * step(0.0001, here.a));
  vec3 sum = here.rgb;
  vec3 total = vec3(1.0);
  if (reach > 0.002) {
    float jitter = grain(gl_FragCoord.xy + fract(uClock) * 61.0) - 0.5;
    for (int i = 0; i < BLUR_STEPS; i++) {
      float t = (float(i) + 0.5 + jitter) / float(BLUR_STEPS) - 0.35;
      vec4 tap = look(vUv - ray * reach * t);
      // Sharp things in front never smear into the world behind them.
      float keep = smoothstep(0.0, 0.004, tap.a);
      vec3 w = keep * mix(vec3(1.0), vec3(1.0 + t * 0.9, 1.0, 1.0 - t * 0.9), uRushed);
      // Lamps are far brighter than anything else. Held back here, they smear smoothly instead of in dots.
      sum += min(tap.rgb, vec3(5.0)) * w;
      total += w;
    }
  }
  gl_FragColor = vec4(sum / total, reach);
}
`

const COMPOSITE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uStreaked;
uniform sampler2D uBloom;
uniform sampler2D uShafts;
uniform vec3 uTint;
uniform vec3 uLight;
uniform float uAspect;
uniform float uExposure;
uniform float uBloomPower;
uniform float uRushed;
uniform float uHurtEdge;
uniform float uWhite;
uniform float uSaturation;
uniform float uClock;
uniform float uCold;
uniform vec4 uHeart;
uniform float uMoving;
${IRIS}
/** Film grain with no pattern in it. */
float speck(vec2 p) {
  uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u);
  return float((q.x ^ q.y) * 1597334673u) / 4294967295.0;
}
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.002); }
float disc(vec2 p, float radius) { float d = length(p) / radius; return smoothstep(1.0, 0.86, d) * (0.45 + 0.55 * d * d); }
vec3 crisp(vec3 here);

/** Averages the three by three pixels around each streaked one, which wipes out the grain the streaks were made with. */
vec3 smoothed() {
  vec4 here = texture2D(uStreaked, vUv);
  if (here.a <= 0.002) return crisp(here.rgb);
  // Two thirds of a pixel out, four soft taps weigh all nine pixels the same.
  vec2 texel = 0.6667 / vec2(textureSize(uStreaked, 0));
  vec4 sum = vec4(here.rgb, 1.0) * 0.001;
  for (int i = 0; i < 4; i++) {
    vec4 tap = texture2D(uStreaked, vUv + vec2(i < 2 ? -texel.x : texel.x, i % 2 == 0 ? -texel.y : texel.y));
    sum += vec4(tap.rgb, 1.0) * smoothstep(0.0, 0.002, tap.a);
  }
  return sum.rgb / sum.a;
}

/**
 * Puts back the bite that a picture loses when a phone stretches it to fill the screen. Only for things that are
 * not streaking. Soft detail gains the most, and hard edges are left alone, or they would turn jagged.
 */
vec3 crisp(vec3 here) {
  vec2 texel = 1.0 / vec2(textureSize(uStreaked, 0));
  vec3 a = squash(texture2D(uStreaked, vUv + vec2(texel.x, 0.0)).rgb), b = squash(texture2D(uStreaked, vUv - vec2(texel.x, 0.0)).rgb);
  vec3 c = squash(texture2D(uStreaked, vUv + vec2(0.0, texel.y)).rgb), d = squash(texture2D(uStreaked, vUv - vec2(0.0, texel.y)).rgb);
  vec3 me = squash(here);
  vec3 low = min(me, min(min(a, b), min(c, d))), high = max(me, max(max(a, b), max(c, d)));
  vec3 pull = sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-4), 0.0, 1.0)) * -0.13;
  return unsquash(clamp((me + (a + b + c + d) * pull) / (1.0 + 4.0 * pull), 0.0, 1.0));
}

/** Faint discs of light between the sun and the middle of the lens, while the sun is in the open. */
vec3 flare() {
  if (uLight.z <= 0.001) return vec3(0.0);
  vec3 seen = min(textureLod(uBloom, uLight.xy, 0.0).rgb, vec3(4.0));
  vec2 shape = vec2(uAspect, 1.0);
  vec2 p = (vUv - 0.5) * shape, axis = (uLight.xy - 0.5) * shape;
  float off = length(axis);
  float power = max(seen.r, max(seen.g, seen.b)) * uLight.z * smoothstep(0.02, 0.22, off);
  vec3 sum = vec3(1.0, 0.45, 0.2) * disc(p + axis * 0.45, 0.055) + vec3(0.35, 0.7, 1.0) * disc(p + axis * 0.8, 0.1) * 0.6;
  sum += vec3(0.45, 1.0, 0.6) * disc(p - axis * 0.38, 0.03) + vec3(1.0, 0.6, 0.85) * disc(p + axis * 1.35, 0.17) * 0.45;
  return sum * power * 0.02;
}

vec3 film(vec3 x) {
  // Filmic curve fitted to the ACES reference look.
  const mat3 into = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 back = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = into * x;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(back * x, 0.0, 1.0);
}

/**
 * The world on the start screen. Everything is cold and grey, apart from the heart, the light it throws, and
 * whatever burns red or amber on the bike. On the word go, the colours run out from the heart over the whole picture.
 */
vec3 chill(vec3 c) {
  float away = length((vUv - uHeart.xy) * vec2(uAspect, 1.0));
  float top = max(c.r, max(c.g, c.b));
  float rich = (top - min(c.r, min(c.g, c.b))) / max(top, 0.02);
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  float warmth = clamp((c.r - c.b) * 4.0, 0.0, 1.0);
  float held = 1.0 - smoothstep(-3.0, -1.0, texture2D(uScene, vUv).a);
  float near = 1.0 - smoothstep(uHeart.z * 0.5, uHeart.z, away);
  float burns = clamp((rich - 0.62) * 5.0, 0.0, 1.0) * clamp((top - 0.42) * 4.0, 0.0, 1.0) * warmth * max(held, near);
  vec3 cold = clamp(luma * vec3(0.86, 0.99, 1.08), 0.0, 1.0);
  float dark = (1.0 - luma) * (1.0 - luma);
  cold = mix(cold, cold * cold * (3.0 - 2.0 * cold), 0.55) * 0.92 + dark * dark * (1.0 - luma) * vec3(0.006, 0.020, 0.030);
  // The light of the heart falls on whatever is close to it, and on nothing in the distance.
  cold *= 1.0 + vec3(0.8, 0.12, -0.38) * near * near * held * (1.0 - 0.75 * smoothstep(0.7, 1.0, luma));
  vec3 still = min(mix(cold, c * 1.04, burns), 1.0);
  // The front of the wave glows, and drags its light along behind it.
  float front = uHeart.w - away;
  float glow = front > 0.0 ? exp(-front * 6.0) : exp(front * 26.0);
  vec3 run = mix(still, c, smoothstep(-0.02, 0.1, front)) + vec3(1.0, 0.62, 0.2) * glow * 0.5 * step(0.001, uHeart.w);
  return clamp(mix(c, run, uCold), 0.0, 1.0);
}

void main() {
  vec3 color = smoothed();
  color += texture2D(uBloom, vUv).rgb * uBloomPower;
  // A picture that stands still in the cold has no reflections in its lens.
  color += texture2D(uShafts, vUv).rgb + flare() * (1.0 - uCold);
  color *= uExposure * uTint;

  vec2 frame = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  float corner = dot(frame, frame);
  color *= 1.0 - corner * (0.42 + uRushed * 0.35);

  color = film(color);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, uSaturation);
  // Gentle contrast around the middle, with cool shadows.
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.22);
  color += (1.0 - smoothstep(0.0, 0.35, luma)) * vec3(-0.004, 0.0, 0.009);

  color = mix(color, vec3(0.78, 0.05, 0.03) * (0.35 + luma), clamp(uHurtEdge * smoothstep(0.1, 0.62, corner) * 1.35, 0.0, 0.8));
  // A flash burns the picture out from its brightest parts.
  color = mix(color * (1.0 + uWhite * 6.0), vec3(1.0, 0.97, 0.93), uWhite * uWhite * uWhite);
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  if (uCold > 0.0) color = chill(color);
#ifdef GAUGE
  gl_FragColor = measured(color);
#else
  // A photo is one picture, which can't flash.
  if (uMoving > 0.5) color *= pow(iris(), 1.0 / 2.2);
  color += (speck(gl_FragCoord.xy + floor(fract(uClock * 7.13) * 977.0)) - 0.5) * 0.02;
  gl_FragColor = vec4(color, 1.0);
#endif
}
`

/**
 * How much of each pixel the things riding with the camera cover. They all write one low number into the
 * streak channel, over a background cleared to 1, so whatever lies between the two is a soft edge.
 */
const CUT_OUT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
void main() {
  gl_FragColor = vec4(0.0, 0.0, 0.0, clamp((1.0 - texture2D(uScene, vUv).a) / ${(1 - HELD_SHARP).toFixed(1)}, 0.0, 1.0));
}
`

export class Post {
  readonly lens = createLens()
  /** The world before the lens gets to it, in high dynamic range. */
  readonly scene: THREE.WebGLRenderTarget
  private readonly quality: Quality
  private readonly pass = new FullscreenPass()
  private readonly streaked: THREE.WebGLRenderTarget
  private readonly shafts: THREE.WebGLRenderTarget
  private readonly mips: THREE.WebGLRenderTarget[]
  private readonly down = screenMaterial(DOWNSAMPLE, {
    uFrom: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 },
  })
  private readonly up = screenMaterial(UPSAMPLE, {
    uFrom: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 },
  }, { blending: THREE.AdditiveBlending, transparent: true })
  private readonly shaft = screenMaterial(SHAFTS, {
    uFrom: { value: null }, uLight: { value: this.lens.light }, uAspect: { value: 1 },
  })
  private readonly streak: THREE.ShaderMaterial
  private readonly composite: THREE.ShaderMaterial
  /** Finishes a tiny copy of the picture for the iris to look at, before the real one is drawn. */
  private readonly gauge: THREE.ShaderMaterial
  private readonly iris = new Iris()
  private readonly cutter: THREE.ShaderMaterial

  constructor(quality: Quality) {
    this.quality = quality
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: quality.samples })
    this.mips = Array.from({ length: quality.bloomLevels }, () => new THREE.WebGLRenderTarget(4, 4, hdr))
    this.shafts = new THREE.WebGLRenderTarget(4, 4, hdr)
    this.streaked = new THREE.WebGLRenderTarget(4, 4, hdr)
    const both = { uAspect: { value: 1 }, uRushed: { value: 0 }, uClock: { value: 0 } }
    this.streak = screenMaterial(`#define BLUR_STEPS ${quality.blurSteps}\n${STREAK}`, {
      uScene: { value: this.scene.texture },
      uFocus: { value: this.lens.focus },
      ...both,
    })
    this.composite = screenMaterial(COMPOSITE, {
      uScene: { value: this.scene.texture },
      uStreaked: { value: this.streaked.texture },
      uBloom: { value: this.mips[0].texture },
      uShafts: { value: this.shafts.texture },
      uTint: { value: this.lens.tint },
      uLight: { value: this.lens.light },
      uExposure: { value: 1 },
      uBloomPower: { value: 1 },
      uHurtEdge: { value: 0 },
      uWhite: { value: 0 },
      uSaturation: { value: 1 },
      uCold: { value: 0 },
      uHeart: { value: this.lens.heart },
      uIris: { value: null },
      uMoving: { value: 1 },
      ...both,
    })
    this.gauge = screenMaterial(`#define GAUGE\n${COMPOSITE}`, this.composite.uniforms)
    // Writes nothing but alpha.
    this.cutter = screenMaterial(CUT_OUT, { uScene: { value: this.scene.texture } }, {
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
    })
  }

  resize(width: number, height: number): void {
    this.scene.setSize(width, height)
    this.streaked.setSize(width, height)
    this.mips.forEach((mip, i) => {
      const scale = 2 ** (i + 1)
      mip.setSize(Math.max(2, Math.round(width / scale)), Math.max(2, Math.round(height / scale)))
    })
    this.shafts.setSize(Math.max(2, Math.round(width / 4)), Math.max(2, Math.round(height / 4)))
    this.shaft.uniforms.uAspect.value = width / height
    this.composite.uniforms.uAspect.value = width / height
  }

  /** Orders every program at once, so the graphics card can build them side by side. */
  compile(renderer: THREE.WebGLRenderer): void {
    const { pass, mips } = this
    for (const material of [this.down, this.up]) pass.compile(renderer, material, mips[0])
    pass.compile(renderer, this.shaft, this.shafts)
    pass.compile(renderer, this.streak, this.streaked)
    this.iris.compile(renderer, pass, this.gauge)
    pass.compile(renderer, this.composite, null)
  }

  /** Draws to the screen, or to `target` for a photo. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, clock: number, target: THREE.WebGLRenderTarget | null = null): void {
    air.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * this.scene.height)
    renderer.setRenderTarget(this.scene)
    renderer.clear()
    renderer.render(scene, camera)
    this.bloom(renderer)
    this.lightShafts(renderer)

    const { lens } = this
    const u = this.composite.uniforms
    u.uExposure.value = lens.exposure
    u.uBloomPower.value = lens.bloom
    u.uRushed.value = lens.rush
    u.uHurtEdge.value = lens.hurt
    u.uWhite.value = lens.flash
    u.uSaturation.value = lens.saturation
    u.uCold.value = lens.cold
    u.uClock.value = clock
    this.pass.render(renderer, this.streak, this.streaked)
    u.uMoving.value = target ? 0 : 1
    if (!target) u.uIris.value = this.iris.look(renderer, this.pass, this.gauge, lens.watched)
    this.pass.render(renderer, this.composite, target)
  }

  /** Leaves the colours of a finished photo alone, and makes it see-through wherever `scene` has nothing riding with the camera. */
  cutOut(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, photo: THREE.WebGLRenderTarget): void {
    renderer.setClearAlpha(1)
    renderer.setRenderTarget(this.scene)
    renderer.render(scene, camera)
    renderer.setClearAlpha(0)
    renderer.autoClear = false
    this.pass.render(renderer, this.cutter, photo)
    renderer.autoClear = true
  }

  private bloom(renderer: THREE.WebGLRenderer): void {
    const { down, up, mips } = this
    let from = this.scene
    mips.forEach((mip, i) => {
      down.uniforms.uFrom.value = from.texture
      down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      down.uniforms.uFirst.value = i === 0 ? 1 : 0
      this.pass.render(renderer, down, mip)
      from = mip
    })
    renderer.autoClear = false
    for (let i = mips.length - 1; i > 0; i -= 1) {
      up.uniforms.uFrom.value = mips[i].texture
      up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height)
      up.uniforms.uGain.value = 0.82
      this.pass.render(renderer, up, mips[i - 1])
    }
    renderer.autoClear = true
  }

  private lightShafts(renderer: THREE.WebGLRenderer): void {
    if (this.lens.light.z <= 0.001) {
      renderer.setRenderTarget(this.shafts)
      renderer.clear()
      return
    }
    this.shaft.uniforms.uFrom.value = this.mips[Math.min(1, this.quality.bloomLevels - 1)].texture
    this.pass.render(renderer, this.shaft, this.shafts)
  }

  dispose(): void {
    for (const target of [this.scene, this.streaked, this.shafts, ...this.mips]) target.dispose()
    for (const material of [this.down, this.up, this.shaft, this.streak, this.composite, this.gauge, this.cutter]) material.dispose()
    this.iris.dispose()
    this.pass.dispose()
  }
}
