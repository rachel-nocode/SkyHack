import * as THREE from 'three'
import { withAir } from './atmosphere'

/**
 * One material for every solid model. Colour, roughness, metal and glow are stored per corner
 * by the modelling kit, so a whole motorcycle is a single draw.
 */

export const PALETTE_SIZE = 8

export interface PaintUniforms {
  uSlots: { value: THREE.Color[] }
  /** Scales everything that glows. */
  uGlow: { value: number }
  /** Whitens the model for a blink when it gets hit. */
  uHurt: { value: number }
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
`

const FRAGMENT_HEADER = /* glsl */ `
uniform float uGlow;
uniform float uHurt;
varying vec3 vPaint;
varying vec3 vFinish;
varying vec3 vLocal;
`

export function createPaintMaterial(colors: readonly string[], grime = 1): PaintMaterial {
  const paint: PaintUniforms = {
    uSlots: {
      value: Array.from({ length: PALETTE_SIZE }, (_, i) => new THREE.Color(colors[i] ?? '#808080')),
    },
    uGlow: { value: 1 },
    uHurt: { value: 0 },
  }
  const material = withAir(new THREE.MeshStandardMaterial(), `paint-${grime}`, (shader) => {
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
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = clamp(vFinish.x + wear * 0.9 * ${grime.toFixed(2)} - uWet * 0.18, 0.05, 1.0);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance += vPaint * vFinish.z * uGlow + vec3(1.0, 0.85, 0.7) * uHurt;
      `)
  }) as PaintMaterial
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
      .replace('uniform float uGlow;', 'uniform sampler2D uConcrete;\nuniform float uGlow;')
      .replace('diffuseColor.rgb = vPaint *', /* glsl */ `
        vec3 facing = abs(normalize(cross(dFdx(vWorld), dFdy(vWorld))));
        vec2 flatUv = facing.y > 0.6 ? vWorld.xz : (facing.x > facing.z ? vWorld.zy : vWorld.xy);
        vec4 stone = texture2D(uConcrete, flatUv * 0.16);
        float stoneness = (1.0 - vFinish.y) * step(vFinish.z, 0.01);
        wear += (stone.a - 0.55) * 1.1 * stoneness;
        diffuseColor.rgb = vPaint *`)
  }
  material.customProgramCacheKey = () => 'structure'
  return material
}

