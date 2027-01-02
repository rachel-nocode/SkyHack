import * as THREE from 'three'
import type { Hall } from './halls'
import { BAKED_SHADE, createPaintMaterial, type PaintMaterial } from './materials'

/**
 * Walls and floors that bring their own light. How daylight and lamps bounce around a hall was worked out in Blender,
 * so all that is left to do here is to look it up, and to take away the sun where a rider stands in it.
 */

const inside = {
  uHallLight: { value: null as THREE.Texture | null },
  uBrightest: { value: 1 },
}

/** What a polished floor mirrors: the picture, where each spot of the world lies on it, and 0 while there is none. */
export const reflected = {
  uMirror: { value: null as THREE.Texture | null },
  uMirrorView: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
}

/** Fine textures. The numbers match the ones in `art/halls.py`. */
const PATTERNS = /* glsl */ `
#define BOARDS 1
#define TERRAZZO 2

Weave patternAt(vec3 grainX, vec3 grainY) {
  Weave w = Weave(vec3(0.0), 1.0, 0.0);
  float pixel = length(grainX) + length(grainY);
  if (vWeave == BOARDS) {
    // On a wall they stand up. Overhead they follow the bend of the vault, all the way down the hall.
    bool overhead = abs(vFacing.y) > 0.02;
    float across = overhead ? atan(vFacing.y, abs(vFacing.x)) * 11.0 : vLocal.z;
    float along = overhead ? vLocal.z : vLocal.y;
    const float WIDE = 0.3;
    float board = across / WIDE;
    float pick = fract(sin(floor(board) * 12.9898 + 4.0) * 43758.5453);
    float edge = abs(fract(board) - 0.5) * 2.0;
    float fibre = textureLod(uNoise, vec2(across * 1.9 + pick, along * 0.11 + pick * 7.0), log2(max(pixel * 900.0, 1.0))).b - 0.5;
    w.tone = 0.86 + pick * 0.26 + fibre * 0.5 - 0.26 * smoothstep(0.5, 1.0, edge);
    w.tone = mix(1.0, w.tone, 1.0 - smoothstep(WIDE * 0.12, WIDE * 0.5, pixel));
  } else if (vWeave == TERRAZZO) {
    vec2 spot = vLocal.xz;
    vec2 slab = floor(spot / 1.4);
    float chips = textureLod(uNoise, spot * 0.47, log2(max(pixel * 480.0, 1.0))).b - 0.5;
    float clouds = textureLod(uNoise, spot * 0.05, 0.0).a - 0.5;
    w.tone = 1.0 + chips * 0.5 + clouds * 0.18 + (fract(sin(dot(slab, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.07;
  }
  return w;
}
`

/** Light from all around and from the sun, straight from the picture. Both were stored as square roots. */
const LOOKED_UP = /* glsl */ `
  // The picture counts from the top down: light in its upper half, sun in its lower half.
  vec3 bounced = texture2D(uHallLight, vec2(vSpot.x, (1.0 - vSpot.y) * 0.5)).rgb;
  bounced *= bounced * uBrightest;
  float sunny = texture2D(uHallLight, vec2(vSpot.x, 1.0 - vSpot.y * 0.5)).r;
  sunny *= sunny;
  reflectedLight.indirectDiffuse = bounced * material.diffuseContribution;
  reflectedLight.directDiffuse = directLight.color * sunny * RECIPROCAL_PI * material.diffuseContribution;
  reflectedLight.indirectSpecular = bounced * material.specularColorBlended;
  reflectedLight.directSpecular *= smoothstep(0.0, 0.1, sunny);
  #ifdef POLISHED
    vec3 toEye = normalize(cameraPosition - vWorld);
    float share = 0.05 + 0.6 * pow(1.0 - clamp(toEye.y, 0.0, 1.0), 4.0);
    vec3 mirrored = bounced;
    if (uMirrorOn > 0.0) {
      // Polished by hand, so it is not quite flat, and things get softer the further they stand from it.
      vec2 at = vMirror.xy / vMirror.w + (textureLod(uNoise, vWorld.xz * 0.21, 0.0).rg - 0.5) * 0.006;
      vec3 sharp = textureLod(uMirror, at, 0.0).rgb;
      vec3 soft = textureLod(uMirror, at + vec2(0.0, 0.006), 2.0).rgb + textureLod(uMirror, at - vec2(0.0, 0.006), 2.0).rgb + textureLod(uMirror, at + vec2(0.0, 0.017), 3.0).rgb + textureLod(uMirror, at - vec2(0.0, 0.017), 3.0).rgb;
      mirrored = mix(mirrored, min(sharp, vec3(8.0)) * 0.35 + min(soft * 0.25, vec3(8.0)) * 0.65, uMirrorOn);
    }
    reflectedLight.indirectDiffuse *= 1.0 - share;
    reflectedLight.directDiffuse *= 1.0 - share;
    reflectedLight.indirectSpecular = mirrored * share;
    reflectedLight.directSpecular *= 1.0 - uMirrorOn;
  #endif
`

/** `polished` floors mirror whatever stands on them. */
export function createHallMaterial(colors: readonly string[], polished = false): PaintMaterial {
  const material = createPaintMaterial(colors, { grime: 0, sculpted: true })
  if (polished) material.defines = { ...material.defines, POLISHED: '' }
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    Object.assign(shader.uniforms, inside, reflected)
    // Without `centroid`, the last pixel along an edge would look up the light of whatever lies next to it on the picture.
    const passed = 'centroid varying vec2 vSpot;\nvarying vec4 vMirror;'
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 dress;\nuniform mat4 uMirrorView;\n${passed}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = dress;')
      .replace('vWorld = (modelMatrix * airWorld).xyz;', 'vWorld = (modelMatrix * airWorld).xyz;\nvMirror = uMirrorView * vec4(vWorld, 1.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('float nookLight(', `${PATTERNS}\nuniform sampler2D uHallLight;\nuniform sampler2D uMirror;\nuniform float uBrightest;\nuniform float uMirrorOn;\n${passed}\nfloat nookLight(`)
      .replace('weaveAt(grainX, grainY);', 'patternAt(grainX, grainY);')
      // The towers outside are part of the picture already.
      .replaceAll('directLight.color *= keyShade(vWorld)', 'directLight.color *= 1.0')
      .replace(BAKED_SHADE, LOOKED_UP)
  }
  material.customProgramCacheKey = () => ['hall', polished].join()
  return material
}

/** Lights every hall material with the picture of this one. Gives back the texture, to be cleared away with the place. */
export function lightHall({ light, brightest }: Hall): THREE.Texture {
  const texture = new THREE.Texture(light)
  Object.assign(texture, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true })
  inside.uHallLight.value = texture
  inside.uBrightest.value = brightest
  return texture
}
