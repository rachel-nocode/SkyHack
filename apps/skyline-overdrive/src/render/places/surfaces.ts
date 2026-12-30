import * as THREE from 'three'
import type { BakedTextures } from '../bake'
import { vehicleColors } from '../bike-model'
import { createHallMaterial } from '../hall-material'
import { heartMaterial, type HeartMaterial } from '../heart-light'
import { createPaintMaterial, createStructureMaterial, type PaintMaterial } from '../materials'
import { ATRIUM_COLORS } from './atrium'
import { birdMaterial } from './birds'
import { facadeMaterial } from './facade'
import { fireMaterial, smokeMaterial } from './fumes'
import { haloMaterial } from './halos'
import { HOSPITAL_COLORS, HOSPITAL_HEART } from './hospital'
import { hologramMaterial, paintedWing } from './hologram'
import { millWallMaterial } from './mill-walls'
import { moltenMaterial } from './molten'
import { rockMaterial } from './mountains'
import { tubeMaterial } from './neon-tubes'
import { CLINIC_COLORS } from './night-shift'
import { MILL_COLORS, STREET_COLORS, STRUCTURE_COLORS, TOWER_COLORS } from './paint'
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
  /** For everything on the walls and roofs of the towers. */
  towers: PaintMaterial
  /** The same paint under a roof, where there is no sky to light it. */
  atrium: PaintMaterial
  /** For the people in the hospital, and what they wear. */
  clinic: PaintMaterial
  /** Rusty steel, out in the open and inside the foundry. */
  mill: PaintMaterial
  foundry: PaintMaterial
  street: PaintMaterial
  /** The hall of the hospital, which brings its own light. */
  hallWalls: PaintMaterial
  hallFloor: PaintMaterial
  ambulance: PaintMaterial
  beacons: PaintMaterial
  /** Never seen itself. For things that are only there to throw a shadow. */
  shadeOnly: THREE.Material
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
  const ambulance = vehicleColors('#f4f0e8', '#e8483a', '#2f9b98')
  return {
    ...createRoadSurfaces(textures, glow),
    structure: createStructureMaterial(STRUCTURE_COLORS, textures.concrete),
    towers: createStructureMaterial(TOWER_COLORS, textures.concrete),
    atrium: createStructureMaterial(ATRIUM_COLORS, textures.concrete, { indoors: true }),
    clinic: createPaintMaterial(CLINIC_COLORS, { fill: 0.5, sculpted: true }),
    mill: createStructureMaterial(MILL_COLORS, textures.concrete, { rusty: true }),
    foundry: createStructureMaterial(MILL_COLORS, textures.concrete, { indoors: true, rusty: true }),
    street: createStructureMaterial(STREET_COLORS, textures.concrete),
    hallWalls: createHallMaterial(HOSPITAL_COLORS),
    hallFloor: createHallMaterial(HOSPITAL_COLORS, true),
    ambulance: createPaintMaterial(ambulance, { grime: 0.5, fill: 0.4, glossy: true, sculpted: true }),
    beacons: createPaintMaterial(ambulance, { sculpted: true }),
    shadeOnly: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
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
