import type * as THREE from 'three'
import type { BakedTextures } from '../bake'
import { createStructureMaterial, type PaintMaterial } from '../materials'
import { ATRIUM_COLORS } from './atrium'
import { facadeMaterial } from './facade'
import { STRUCTURE_COLORS } from './paint'
import { createRoadSurfaces, type RoadSurfaces } from './road-surfaces'
import { lampConeMaterial } from './roadside'
import { SignAtlas, signMaterial } from './signs'

/**
 * The materials that every place is built from. They are made once and kept, so riding on
 * to the next place never waits for the graphics card to build its shaders again.
 */
export interface Surfaces extends RoadSurfaces {
  structure: PaintMaterial
  /** The same paint under a roof, where there is no sky to light it. */
  atrium: PaintMaterial
  facade: THREE.Material
  lampCone: THREE.Material
  sign: THREE.Material
  atlas: SignAtlas
}

export function createSurfaces(textures: BakedTextures, anisotropy: number): Surfaces {
  const atlas = new SignAtlas(anisotropy)
  return {
    ...createRoadSurfaces(textures),
    structure: createStructureMaterial(STRUCTURE_COLORS, textures.concrete),
    atrium: createStructureMaterial(ATRIUM_COLORS, textures.concrete, true),
    facade: facadeMaterial(),
    lampCone: lampConeMaterial(),
    sign: signMaterial(atlas),
    atlas,
  }
}
