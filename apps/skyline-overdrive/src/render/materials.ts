import * as THREE from 'three'
import { withAir } from './atmosphere'
import { GLOSSY_REFLECTIONS } from './gloss'
import { BIKE_CANVAS } from './livery'
import { BRIGHTEST } from './modeling'
import { WEAVES } from './weaves'

/**
 * One material for every solid model. Colour, roughness, metal and glow are stored per corner
 * by the modelling kit, so a whole motorcycle is a single draw.
 */

export const PALETTE_SIZE = 8

export interface PaintUniforms {
  uSlots: { value: THREE.Color[] }
  /** Scales everything that glows. */
  uShine: { value: number }
  /** Lights the model up for a blink when it gets hit. Needs `fill`. */
  uHurt: { value: number }
  /** Light that burns along the outline: the fire of overdrive, or a power. Needs `fill`. */
  uBlaze: { value: THREE.Color }
  uDecal: { value: THREE.Texture | null }
}

export interface PaintMaterial extends THREE.MeshStandardMaterial {
  paint: PaintUniforms
}

const VERTEX_HEADER = /* glsl */ `
attribute vec4 surface;
#ifdef USE_INSTANCING
  /** The colour of the bodywork, and how brightly everything on it glows. That is 1 when only a colour is given. */
  attribute vec4 aTint;
#endif
#ifdef SCULPTED
  attribute vec4 shade;
#endif
uniform vec3 uSlots[${PALETTE_SIZE}];
varying vec3 vPaint;
varying vec4 vFinish;
varying vec3 vLocal;
varying vec3 vFacing;
flat varying int vSlot;
flat varying int vWeave;
#ifdef DRESSED
  attribute vec2 dress;
  varying vec2 vDress;
  flat varying int vPainted;
#endif
`

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
int kind = int(surface.x + 0.5);
vSlot = kind & 7;
vWeave = (kind >> 3) & 15;
#ifdef DRESSED
  vPainted = kind >> 7;
  vDress = dress;
#endif
vPaint = uSlots[vSlot];
vFinish = vec4(surface.yz / 255.0, surface.w * ${(BRIGHTEST / 255).toFixed(6)}, 1.0);
#ifdef USE_INSTANCING
  if (vSlot == 0) vPaint = aTint.rgb;
  vFinish.z *= aTint.a;
#endif
#ifdef SCULPTED
  vFinish.w = 1.0 - shade.x;
#endif
vLocal = position;
vFacing = normal;
`

const FRAGMENT_HEADER = /* glsl */ `
uniform float uShine;
uniform float uHurt;
uniform vec3 uBlaze;
uniform sampler2D uDecal;
varying vec3 vPaint;
varying vec4 vFinish;
varying vec3 vLocal;
varying vec3 vFacing;
flat varying int vSlot;
flat varying int vWeave;
#ifdef DRESSED
  varying vec2 vDress;
  flat varying int vPainted;
#endif
#ifdef SCULPTED
${WEAVES}
#endif
/** Roughness, metal, glow, and how open to the sky this spot is. Right on the edge of a model the corners promise more than there is, like a shade below zero. */
#define FINISH clamp(vFinish, vec4(0.0), vec4(1.0, 1.0, ${BRIGHTEST.toFixed(1)}, 1.0))
/** Deep folds only see light that comes straight at them. */
float nookLight(vec3 facing, vec3 toLight) {
  return clamp(abs(dot(facing, toLight)) + 2.0 * FINISH.w * FINISH.w - 1.0, 0.0, 1.0);
}
`

const { fromZ, toZ, fromY, toY, halfWidth, sideShare } = BIKE_CANVAS
const length = toZ - fromZ
const topMiddle = 0.5 - sideShare
/** GLSL needs a dot in every number. */
const n = (value: number) => value.toFixed(5)

/**
 * Where on the painted canvas each kind of model looks up its graphics. The lookup jumps where one view
 * of the model meets the next, so the blur level is measured on the model itself. Left to the graphics
 * card, every jump would show up as a dotted black line.
 */
const DECALS = {
  none: '',
  bike: /* glsl */ `
    if (vSlot == 0) {
      float along = (vLocal.z - (${n(fromZ)})) / ${n(length)};
      float up = clamp((vLocal.y - ${n(fromY)}) / ${n(toY - fromY)}, 0.004, 0.996);
      // The hump between the tail wings is painted from above too, right down its sides.
      bool above = vFacing.y > 0.72 || (vLocal.z > 0.5 && abs(vLocal.x) < 0.066);
      // The mudguard sits under the nose, so it borrows its stripes from just in front of it.
      if (above && vLocal.y < 0.66) along = min(along, 0.05);
      vec2 at = above
        ? vec2(along, ${n(topMiddle)} * (1.0 - clamp(vLocal.x / ${n(halfWidth)}, -0.99, 0.99)))
        : vec2(along, (vLocal.x < 0.0 ? ${n(1 - sideShare)} : ${n(1 - sideShare * 2)}) + up * ${n(sideShare)});
      vec2 across = above ? vec2(grainX.x, grainY.x) * ${n(topMiddle / halfWidth)} : vec2(grainX.y, grainY.y) * ${n(sideShare / (toY - fromY))};
      vec2 stepX = vec2(grainX.z / ${n(length)}, across.x);
      vec2 stepY = vec2(grainY.z / ${n(length)}, across.y);
      diffuseColor.rgb = textureGrad(uDecal, at, stepX, stepY).rgb * (1.0 + wear);
    }
  `,
  /** Suits carry their own map of the canvas, one spot for every corner. */
  suit: /* glsl */ `
    vec2 dressX = dFdx(vDress);
    vec2 dressY = dFdy(vDress);
    if (vPainted == 1) diffuseColor.rgb = textureGrad(uDecal, vDress, dressX, dressY).rgb * (1.0 + wear);
  `,
} as const

export interface PaintOptions {
  grime?: number
  /** 1 for things fixed to the world, 0 for things that ride along with the camera. */
  motion?: number
  decal?: keyof typeof DECALS
  /** Soft light from the camera's side, so a model never turns into a silhouette. */
  fill?: number
  /** Mirrors the road and the towers, and lays clear lacquer over smooth paint. */
  glossy?: boolean
  /** For models from Blender: uses the shade baked into them, and draws fine textures like carbon and leather. */
  sculpted?: boolean
}

export function createPaintMaterial(colors: readonly string[], options: PaintOptions = {}): PaintMaterial {
  const { grime = 1, motion = 1, decal = 'none', fill = 0, glossy = false, sculpted = false } = options
  const paint: PaintUniforms = {
    uSlots: {
      value: Array.from({ length: PALETTE_SIZE }, (_, i) => new THREE.Color(colors[i] ?? '#808080')),
    },
    uShine: { value: 1 },
    uHurt: { value: 0 },
    uBlaze: { value: new THREE.Color(0, 0, 0) },
    uDecal: { value: null },
  }
  const extend = (shader: THREE.WebGLProgramParametersWithUniforms): void => {
    Object.assign(shader.uniforms, paint)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
      .replace('#include <begin_vertex>', VERTEX_BODY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 grainX = dFdx(vLocal);
        vec3 grainY = dFdy(vLocal);
        vec3 grit = texture2D(uNoise, vLocal.zy * 0.9 + vLocal.x * 0.37).rgb;
        float wear = (grit.r - 0.5) * 0.10 + (grit.b - 0.5) * 0.12;
        diffuseColor.rgb = vPaint * (1.0 + wear * ${grime.toFixed(2)});
        ${DECALS[decal]}
        float roughnessFactor = FINISH.x + wear * 0.9 * ${grime.toFixed(2)} - uWet * 0.18;
        float metalnessFactor = FINISH.y;
      `)
      .replace('#include <roughnessmap_fragment>', sculpted ? /* glsl */ `
        Weave weave = weaveAt(grainX, grainY);
        diffuseColor.rgb *= weave.tone;
        roughnessFactor += weave.rough;
      ` : '')
      .replace('#include <metalnessmap_fragment>', /* glsl */ `
        ${glossy ? LACQUER : ''}
        roughnessFactor = clamp(roughnessFactor, 0.05, 1.0);
      `)
      .replace('#include <normal_fragment_maps>', sculpted ? 'normal = tip(normal, weave.slope, grainX, grainY, -dFdx(vViewPosition), -dFdy(vViewPosition));' : '')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance += vPaint * FINISH.z * uShine;
        ${fill > 0 ? FILL.replace('FILL', fill.toFixed(2)) : ''}
      `)
    if (sculpted) shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', BAKED_SHADE)
    if (glossy) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', GLOSSY_REFLECTIONS)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = lacquer;\nmaterial.clearcoatF0 = vec3(0.09);')
    }
  }
  const base = glossy ? new THREE.MeshPhysicalMaterial({ clearcoat: 1 }) : new THREE.MeshStandardMaterial()
  if (sculpted) base.defines = { ...base.defines, SCULPTED: '' }
  if (decal === 'suit') base.defines = { ...base.defines, DRESSED: '' }
  const material = withAir(base, {
    key: ['paint', grime, decal, fill, glossy, sculpted].join(), motion, extend,
    nook: sculpted ? 'nookLight(normal, directLight.direction)' : undefined,
  }) as PaintMaterial
  material.paint = paint
  return material
}

/** Soft light from the camera's side, and a bright edge where the sun or moon wraps around from behind. */
const FILL = /* glsl */ `
  float squareOn = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  totalEmissiveRadiance += diffuseColor.rgb * (uHorizon * 0.75 + 0.12 + uNight * 0.1) * FINISH.w * FILL * pow(squareOn, 1.5);
  float wrapped = clamp(dot(inverseTransformDirection(normal, viewMatrix), uKeyDir) * 0.6 + 0.4, 0.0, 1.0) * (1.0 - uRoof);
  float rim = pow(1.0 - squareOn, 3.0);
  totalEmissiveRadiance += uKeyColor * (diffuseColor.rgb * 0.5 + 0.035) * rim * wrapped * FINISH.w * RIM;
  // A blow is like a camera going off: the paint flares up and the outline burns, but the shape stays.
  totalEmissiveRadiance += vec3(1.0, 0.85, 0.7) * uHurt * (diffuseColor.rgb * 1.6 + 0.05 + rim * 1.4);
  totalEmissiveRadiance += uBlaze * (diffuseColor.rgb * 0.25 + rim * 3.2);
`.replace('RIM', '0.55')

/** Smooth paint sits under clear lacquer: a dull metallic colour with a sharp mirror on top. */
const LACQUER = /* glsl */ `
  float lacquer = step(FINISH.x, 0.3) * step(FINISH.y, 0.3) * step(FINISH.z, 0.01);
  roughnessFactor += lacquer * 0.2;
  metalnessFactor = mix(metalnessFactor, 0.35, lacquer);
`

/** Dims light from all around by the shade baked into the model. */
export const BAKED_SHADE = /* glsl */ `
  reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(FINISH.w, material.diffuseContribution);
  float square = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(square, FINISH.w, material.roughness);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= computeSpecularOcclusion(saturate(dot(geometryClearcoatNormal, geometryViewDir)), FINISH.w, material.clearcoatRoughness);
  #endif
`

/** Under a roof there is no sky, only light from the hall itself. */
const HALL_LIGHT = /* glsl */ `
  float upward = inverseTransformDirection(normal, viewMatrix).y;
  reflectedLight.indirectDiffuse = uRoofGlow.rgb * (0.6 + uRoofGlow.w * upward) * material.diffuseContribution;
  reflectedLight.indirectSpecular = uRoofGlow.rgb * dot(reflectedLight.indirectSpecular, vec3(0.5));
`

/** Steel plates that are each a shade lighter or darker than the next, with rust running down over them. */
const RUST = /* glsl */ `
  float rust = smoothstep(0.44, 0.74, texture2D(uNoise, flatUv * vec2(0.11, 0.017)).a * 0.55 + texture2D(uNoise, flatUv * 0.043 + 0.31).a * 0.55) * step(FINISH.z, 0.01);
  vec2 plate = flatUv / vec2(3.1, 2.3);
  plate.x += mod(floor(plate.y), 2.0) * 0.5;
  tone *= mix(1.0, 0.82 + 0.36 * fract(sin(dot(floor(plate), vec2(12.9898, 78.233))) * 43758.5453), step(0.05, FINISH.y));
  tone = mix(tone, vec3(0.23, 0.085, 0.035), rust * 0.62);
`

export interface StructureOptions {
  /** Under a roof, where there is no sky to light it. */
  indoors?: boolean
  rusty?: boolean
}

/** Concrete, steel and signs: static things beside the road, with real-world sized texture. */
export function createStructureMaterial(colors: readonly string[], concrete: THREE.Texture, { indoors = false, rusty = false }: StructureOptions = {}): PaintMaterial {
  const material = createPaintMaterial(colors)
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.uConcrete = { value: concrete }
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform float uShine;', 'uniform sampler2D uConcrete;\nuniform float uShine;')
      .replace('diffuseColor.rgb = vPaint *', /* glsl */ `
        vec3 facing = abs(cross(dFdx(vWorld), dFdy(vWorld)));
        facing /= max(length(facing), 1e-9);
        vec2 flatUv = facing.y > 0.6 ? vWorld.xz : (facing.x > facing.z ? vWorld.zy : vWorld.xy);
        vec4 stone = texture2D(uConcrete, flatUv * 0.16);
        float stoneness = (1.0 - FINISH.y) * step(FINISH.z, 0.01);
        wear += (stone.a - 0.55) * 1.1 * stoneness;
        vec3 tone = vPaint;
        ${rusty ? RUST : ''}
        diffuseColor.rgb = tone *`)
    if (rusty) shader.fragmentShader = shader.fragmentShader.replace('float metalnessFactor = FINISH.y;', 'roughnessFactor += rust * 0.3;\nfloat metalnessFactor = FINISH.y * (1.0 - rust);')
    if (indoors) shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', HALL_LIGHT)
  }
  material.customProgramCacheKey = () => ['structure', indoors, rusty].join()
  return material
}

/**
 * Blending for effects. The lens keeps its streak amounts in alpha, so effects may add
 * colour to the picture but must leave alpha alone.
 */
export const ADD_LIGHT = {
  transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const satisfies THREE.ShaderMaterialParameters

export const COVER = {
  ...ADD_LIGHT, blendDst: THREE.OneMinusSrcAlphaFactor,
} as const satisfies THREE.ShaderMaterialParameters

/**
 * Light that flies along with the bikes: jets and trails. It would smear into dots with the rushing road, so its
 * alpha says how much of the streak to hold back. Its colour comes already multiplied.
 */
export const STEADY_LIGHT = {
  ...ADD_LIGHT, blendSrc: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const satisfies THREE.ShaderMaterialParameters
