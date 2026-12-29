import * as THREE from 'three'
import type { CloudSheet } from './atmosphere'
import { FullscreenPass, screenMaterial } from './bake'
import { download } from './download'
import goldenFile from './skies/golden.webp?url'
import layout from './skies/layout.json'
import nightFile from './skies/night.webp?url'
import stormFile from './skies/storm.webp?url'

/**
 * Clouds with real volume are far too much work for a phone, so `art/sky.py` works out how light moves through
 * them ahead of time. Each sky arrives as one black and white sheet with four pictures on it.
 */

export type SkySheets = Record<CloudSheet, ImageBitmap>

const FILES: Record<CloudSheet, string> = { golden: goldenFile, storm: stormFile, night: nightFile }

export async function loadSkies(): Promise<SkySheets> {
  const sheets = await Promise.all(Object.entries(FILES).map(async ([id, file]) => [id, await createImageBitmap(
    new Blob([await download(file)], { type: 'image/webp' }),
    // The sheets hold measurements, not colours, so nothing may tidy them up on the way in.
    { colorSpaceConversion: 'none', premultiplyAlpha: 'none' },
  )]))
  return Object.fromEntries(sheets)
}

const UNPACK = /* glsl */ `
uniform sampler2D uSheet;
void main() {
  // Pictures count rows from the top, graphics cards from the bottom.
  ivec2 size = textureSize(uSheet, 0) / 2;
  ivec2 at = ivec2(int(gl_FragCoord.x), size.y - 1 - int(gl_FragCoord.y));
  gl_FragColor = vec4(
    texelFetch(uSheet, at, 0).r, texelFetch(uSheet, at + ivec2(size.x, 0), 0).r,
    texelFetch(uSheet, at + ivec2(0, size.y), 0).r, texelFetch(uSheet, at + size, 0).r);
}
`

/** Folds each sheet's four pictures into the four channels of one texture. */
export function unpackSkies(renderer: THREE.WebGLRenderer, sheets: SkySheets): Record<CloudSheet, THREE.WebGLRenderTarget> {
  const pass = new FullscreenPass()
  const unpack = (sheet: ImageBitmap): THREE.WebGLRenderTarget => {
    const from = new THREE.Texture(sheet)
    Object.assign(from, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, needsUpdate: true })
    const target = new THREE.WebGLRenderTarget(sheet.width / 2, sheet.height / 2, { depthBuffer: false, generateMipmaps: false, wrapS: THREE.RepeatWrapping })
    const material = screenMaterial(UNPACK, { uSheet: { value: from } })
    pass.render(renderer, material, target)
    material.dispose()
    from.dispose()
    return target
  }
  const skies = Object.fromEntries(Object.entries(sheets).map(([id, sheet]) => [id, unpack(sheet)])) as Record<CloudSheet, THREE.WebGLRenderTarget>
  renderer.setRenderTarget(null)
  pass.dispose()
  return skies
}

const number = (value: number) => value.toFixed(5)

/** Clouds for any shader that has the shared air. Works for the sky itself and for whatever mirrors it. */
export const CLOUDS = /* glsl */ `
uniform sampler2D uClouds;
uniform sampler2D uCloudsNext;
uniform float uCloudTurn;

vec2 skySpot(vec3 dir) {
  const vec2 ahead = vec2(${number(Math.sin(layout.ahead))}, ${number(-Math.cos(layout.ahead))});
  float forward = dot(dir.xz, ahead);
  float right = dot(dir.xz, vec2(-ahead.y, ahead.x));
  float across = atan(right * ${number(layout.zoom)}, length(dir.xz) + forward + 1e-5) * ${number(1 / Math.PI)} + 0.5;
  float rise = (asin(clamp(dir.y, -1.0, 1.0)) - ${number(layout.lowest)}) / ${number(Math.PI / 2 - layout.lowest)};
  return vec2(across, pow(max(rise, 0.0), ${number(1 / layout.curve)}));
}

/** Light from the sun, from the sky and from below, and how solid the clouds are. */
vec4 cloudsAt(sampler2D sheet, vec2 spot) {
  vec4 found = textureLod(sheet, spot, 0.0);
  found.r *= found.r * ${number(layout.brightest)};
  return found;
}

/** Puts the clouds and the haze of the horizon in front of whatever lies behind them. */
vec3 behindClouds(vec3 c, vec3 dir) {
  vec2 spot = skySpot(dir);
  vec4 cloud = cloudsAt(uClouds, spot);
  if (uCloudTurn > 0.0) cloud = mix(cloud, cloudsAt(uCloudsNext, spot), uCloudTurn);
  c = c * (1.0 - cloud.a) + uCloudLit * cloud.r * 1.5 + uCloudShade * cloud.g + uCloudBase * cloud.b;
  // Lightning lights the clouds from inside, most of all around the bolt.
  c += uFlash * vec3(0.55, 0.62, 0.8) * cloud.a * (0.15 + cloud.g) * (0.3 + 2.4 * exp((dot(dir, uStrike) - 1.0) * 9.0));
  // Close to the horizon everything sinks into the haze that the towers fade into.
  return mix(c, airAlong(dir), exp(-max(dir.y, 0.0) * 16.0) * 0.9);
}
`
