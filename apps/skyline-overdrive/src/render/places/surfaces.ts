import type * as THREE from 'three'
import type { BakedTextures } from '../bake'
import { heartMaterial, type HeartMaterial } from '../heart-light'
import { createStructureMaterial, type PaintMaterial } from '../materials'
import { ATRIUM_COLORS } from './atrium'
import { birdMaterial } from './birds'
import { facadeMaterial } from './facade'
import { fireMaterial, smokeMaterial } from './fumes'
import { haloMaterial } from './halos'
import { HOSPITAL_HEART } from './hospital'
import { hologramMaterial, paintedWing } from './hologram'
import { millWallMaterial } from './mill-walls'
import { moltenMaterial } from './molten'
import { rockMaterial } from './mountains'
import { tubeMaterial } from './neon-tubes'
import { CLINIC_COLORS } from './night-shift'
import { MILL_COLORS, STREET_COLORS, STRUCTURE_COLORS } from './paint'
import type { Painted } from './painted'
import { createRoadSurfaces, type RoadSurfaces } from './road-surfaces'
import { paintedRooms } from './room-art'
import { RoadsideGlow } from './roadside-glow'
import { lampConeMaterial } from './roadside'
import { SignAtlas, signMaterial } from './signs'
import { showerMaterial } from './spark-showers'
import { streetWallMaterial } from './street-walls'

/**
 * The materials that every place is built from. They are made once and kept, so riding on
 * to the next place never waits for the graphics card to build its shaders again.
 */
export interface Surfaces extends RoadSurfaces {
  structure: PaintMaterial
  /** The same paint under a roof, where there is no sky to light it. */
  atrium: PaintMaterial
  /** For the people in the hospital, and what they wear. */
  clinic: PaintMaterial
  /** Rusty steel, out in the open and inside the foundry. */
  mill: PaintMaterial
  foundry: PaintMaterial
  street: PaintMaterial
  facade: THREE.Material
  millWalls: THREE.Material
  streetWalls: THREE.Material
  molten: THREE.Material
  rock: THREE.Material
  smoke: THREE.Material
  fire: THREE.Material
  halo: THREE.Material
  spark: THREE.Material
  tube: THREE.Material
  hologram: THREE.Material
  bird: THREE.Material
  heart: HeartMaterial
  lampCone: THREE.Material
  sign: THREE.Material
  atlas: SignAtlas
  /** Pictures for the windows and screens of the narrow streets, and for the moth that hangs over them. */
  rooms: Painted
  wing: Painted
  glow: RoadsideGlow
}

export function createSurfaces(textures: BakedTextures, anisotropy: number): Surfaces {
  const atlas = new SignAtlas(anisotropy)
  const rooms = paintedRooms()
  const wing = paintedWing()
  const glow = new RoadsideGlow()
  return {
    ...createRoadSurfaces(textures, glow),
    structure: createStructureMaterial(STRUCTURE_COLORS, textures.concrete),
    atrium: createStructureMaterial(ATRIUM_COLORS, textures.concrete, { indoors: true }),
    clinic: createStructureMaterial(CLINIC_COLORS, textures.concrete, { indoors: true }),
    mill: createStructureMaterial(MILL_COLORS, textures.concrete, { rusty: true }),
    foundry: createStructureMaterial(MILL_COLORS, textures.concrete, { indoors: true, rusty: true }),
    street: createStructureMaterial(STREET_COLORS, textures.concrete),
    facade: facadeMaterial(),
    millWalls: millWallMaterial(),
    streetWalls: streetWallMaterial(rooms),
    molten: moltenMaterial(),
    rock: rockMaterial(textures.concrete),
    smoke: smokeMaterial(),
    fire: fireMaterial(),
    halo: haloMaterial(),
    spark: showerMaterial(),
    tube: tubeMaterial(),
    hologram: hologramMaterial(wing),
    heart: heartMaterial(HOSPITAL_HEART),
    bird: birdMaterial(),
    lampCone: lampConeMaterial(),
    sign: signMaterial(atlas),
    atlas,
    rooms,
    wing,
    glow,
  }
}
