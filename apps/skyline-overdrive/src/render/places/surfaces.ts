import type * as THREE from 'three'
import type { BakedTextures } from '../bake'
import { createStructureMaterial, type PaintMaterial } from '../materials'
import { ATRIUM_COLORS } from './atrium'
import { facadeMaterial } from './facade'
import { fireMaterial, smokeMaterial } from './fumes'
import { haloMaterial } from './halos'
import { millWallMaterial } from './mill-walls'
import { moltenMaterial } from './molten'
import { MILL_COLORS, STRUCTURE_COLORS } from './paint'
import { createRoadSurfaces, type RoadSurfaces } from './road-surfaces'
import { RoadsideGlow } from './roadside-glow'
import { lampConeMaterial } from './roadside'
import { SignAtlas, signMaterial } from './signs'
import { showerMaterial } from './spark-showers'

/**
 * The materials that every place is built from. They are made once and kept, so riding on
 * to the next place never waits for the graphics card to build its shaders again.
 */
export interface Surfaces extends RoadSurfaces {
  structure: PaintMaterial
  /** The same paint under a roof, where there is no sky to light it. */
  atrium: PaintMaterial
  /** Rusty steel, out in the open and inside the foundry. */
  mill: PaintMaterial
  foundry: PaintMaterial
  facade: THREE.Material
  millWalls: THREE.Material
  molten: THREE.Material
  smoke: THREE.Material
  fire: THREE.Material
  halo: THREE.Material
  spark: THREE.Material
  lampCone: THREE.Material
  sign: THREE.Material
  atlas: SignAtlas
  glow: RoadsideGlow
}

export function createSurfaces(textures: BakedTextures, anisotropy: number): Surfaces {
  const atlas = new SignAtlas(anisotropy)
  const glow = new RoadsideGlow()
  return {
    ...createRoadSurfaces(textures, glow),
    structure: createStructureMaterial(STRUCTURE_COLORS, textures.concrete),
    atrium: createStructureMaterial(ATRIUM_COLORS, textures.concrete, { indoors: true }),
    mill: createStructureMaterial(MILL_COLORS, textures.concrete, { rusty: true }),
    foundry: createStructureMaterial(MILL_COLORS, textures.concrete, { indoors: true, rusty: true }),
    facade: facadeMaterial(),
    millWalls: millWallMaterial(),
    molten: moltenMaterial(),
    smoke: smokeMaterial(),
    fire: fireMaterial(),
    halo: haloMaterial(),
    spark: showerMaterial(),
    lampCone: lampConeMaterial(),
    sign: signMaterial(atlas),
    atlas,
    glow,
  }
}
