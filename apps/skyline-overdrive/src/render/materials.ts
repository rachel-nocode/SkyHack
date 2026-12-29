import * as THREE from 'three'
import { withAir } from './atmosphere'
import { SIDE_VIEW, TOP_VIEW } from './livery'

/**
 * One material for every solid model. Colour, roughness, metal and glow are stored per corner
 * by the modelling kit, so a whole motorcycle is a single draw.
 */

export const PALETTE_SIZE = 8

export interface PaintUniforms {
  uSlots: { value: THREE.Color[] }
  /** Scales everything that glows. */
  uShine: { value: number }
  /** Whitens the model for a blink when it gets hit. */
  uHurt: { value: number }
  uDecal: { value: THREE.Texture | null }
}

export interface PaintMaterial extends THREE.MeshStandardMaterial {
  paint: PaintUniforms
}

const VERTEX_HEADER = /* glsl */ `
attribute vec4 surface;
#ifdef USE_INSTANCING
  attribute vec3 aTint;
#endif
uniform vec3 uSlots[${PALETTE_SIZE}];
varying vec3 vPaint;
varying vec3 vFinish;
varying vec3 vLocal;
varying vec3 vFacing;
flat varying int vSlot;
`

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
int slot = int(surface.x + 0.5);
vPaint = uSlots[slot];
#ifdef USE_INSTANCING
  if (slot == 0) vPaint = aTint;
#endif
vFinish = surface.yzw;
vLocal = position;
vFacing = normal;
vSlot = slot;
`

const FRAGMENT_HEADER = /* glsl */ `
uniform float uShine;
uniform float uHurt;
uniform sampler2D uDecal;
varying vec3 vPaint;
varying vec3 vFinish;
varying vec3 vLocal;
varying vec3 vFacing;
flat varying int vSlot;
`

const sideLength = SIDE_VIEW.toZ - SIDE_VIEW.fromZ
const sideHeight = SIDE_VIEW.toY - SIDE_VIEW.fromY

/**
 * Where on the painted canvas each kind of model looks up its graphics. The lookup jumps where one view
 * of the model meets the next, so the blur level is measured on the model itself. Left to the graphics
 * card, every jump would show up as a dotted black line.
 */
const DECALS = {
  none: '',
  bike: /* glsl */ `
    vec3 artX = dFdx(vLocal);
    vec3 artY = dFdy(vLocal);
    if (vSlot == 0) {
      float along = (vLocal.z - (${SIDE_VIEW.fromZ.toFixed(3)})) / ${sideLength.toFixed(3)};
      float up = clamp((vLocal.y - ${SIDE_VIEW.fromY.toFixed(3)}) / ${sideHeight.toFixed(3)}, 0.004, 0.996);
      bool above = vFacing.y > 0.72;
      vec2 at = above
        ? vec2(along, 0.25 - clamp(vLocal.x / ${TOP_VIEW.toFixed(3)}, -0.99, 0.99) * 0.25)
        : vec2(along, vLocal.x < 0.0 ? 0.75 + up * 0.25 : 0.5 + up * 0.25);
      vec2 across = above ? vec2(artX.x, artY.x) * ${(0.25 / TOP_VIEW).toFixed(4)} : vec2(artX.y, artY.y) * ${(0.25 / sideHeight).toFixed(4)};
      vec2 stepX = vec2(artX.z / ${sideLength.toFixed(3)}, across.x);
      vec2 stepY = vec2(artY.z / ${sideLength.toFixed(3)}, across.y);
      diffuseColor.rgb = textureGrad(uDecal, at, stepX, stepY).rgb * (1.0 + wear);
    }
  `,
  suit: /* glsl */ `
    vec2 artX = dFdx(vLocal.xy) * 0.5;
    vec2 artY = dFdy(vLocal.xy) * 0.5;
    if (vSlot == 2) {
      vec2 at = vec2((vFacing.z > 0.0 ? 0.25 : 0.75) + clamp(vLocal.x, -0.49, 0.49) * 0.5, vLocal.y * 0.5);
      diffuseColor.rgb = textureGrad(uDecal, at, artX, artY).rgb * (1.0 + wear);
    }
  `,
} as const

export interface PaintOptions {
  grime?: number
  /** 1 for things fixed to the world, 0 for things that ride along with the camera. */
  motion?: number
  decal?: keyof typeof DECALS
  /** Soft light from the camera's side, so a model never turns into a silhouette. */
  fill?: number
}

export function createPaintMaterial(
  colors: readonly string[], { grime = 1, motion = 1, decal = 'none', fill = 0 }: PaintOptions = {},
): PaintMaterial {
  const paint: PaintUniforms = {
    uSlots: {
      value: Array.from({ length: PALETTE_SIZE }, (_, i) => new THREE.Color(colors[i] ?? '#808080')),
    },
    uShine: { value: 1 },
    uHurt: { value: 0 },
    uDecal: { value: null },
  }
  const material = withAir(new THREE.MeshStandardMaterial(), { key: `paint-${grime}-${decal}-${fill}`, motion, extend: (shader) => {
    Object.assign(shader.uniforms, paint)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
      .replace('#include <begin_vertex>', VERTEX_BODY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 grit = texture2D(uNoise, vLocal.zy * 0.9 + vLocal.x * 0.37).rgb;
        float wear = (grit.r - 0.5) * 0.10 + (grit.b - 0.5) * 0.12;
        diffuseColor.rgb = vPaint * (1.0 + wear * ${grime.toFixed(2)});
        ${DECALS[decal]}
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = clamp(vFinish.x + wear * 0.9 * ${grime.toFixed(2)} - uWet * 0.18, 0.05, 1.0);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance += vPaint * vFinish.z * uShine + vec3(1.0, 0.85, 0.7) * uHurt;
        ${fill > 0 ? `totalEmissiveRadiance += diffuseColor.rgb * (uHorizon * 0.75 + 0.12) * ${fill.toFixed(2)} * pow(max(dot(normal, normalize(vViewPosition)), 0.0), 1.5);` : ''}
      `)
  } }) as PaintMaterial
  material.paint = paint
  return material
}

/** Concrete, steel and signs: static things beside the road, with real-world sized texture. */
export function createStructureMaterial(colors: readonly string[], concrete: THREE.Texture): PaintMaterial {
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
        float stoneness = (1.0 - vFinish.y) * step(vFinish.z, 0.01);
        wear += (stone.a - 0.55) * 1.1 * stoneness;
        diffuseColor.rgb = vPaint *`)
  }
  material.customProgramCacheKey = () => 'structure'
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
