import * as THREE from 'three'
import { clamp01, lerp } from '../sim/math'
import type { Race } from '../sim/race'
import { darkness } from './atmosphere'
import { createPaintMaterial, type PaintMaterial } from './materials'
import { Modeler } from './modeling'
import { AMBER, DARK_STEEL, STEEL, STRUCTURE_COLORS } from './places/paint'
import { DOOR, ENTRY } from './places/toll-gates'
import { roadMatrix } from './ribbon'

/** Metres past the first gate where its door lets go, and how much further on it hits the road. */
const LETS_GO = 9
const FALLS_FOR = 26

/** Ribbed plates, painted with stripes along the bottom. Stands on the road, facing both ways. */
function doorModel(): THREE.BufferGeometry {
  const { width, height, thick } = DOOR
  const m = new Modeler()
  m.paint(DARK_STEEL, 0.5, 0.55).move(0, height / 2, 0, () => m.box(width, height, thick * 0.6))
  m.paint(STEEL, 0.5, 0.6)
  const bays = 7
  for (const face of [-1, 1]) {
    const z = face * thick * 0.36
    for (let i = 0; i <= bays; i += 1) m.move(-width / 2 + (width * i) / bays, height / 2, z, () => m.box(0.42, height, 0.34))
    for (const y of [2.15, 5]) m.move(0, y, z, () => m.box(width, 0.42, 0.26))
  }
  // Slanted stripes right across, like on the edge of anything that can crush you.
  const stripe = 1.05
  for (const face of [-1, 1]) {
    for (let x = -width / 2 + stripe; x < width / 2 - stripe * 0.4; x += stripe * 2) {
      m.paint(AMBER, 0.55, 0.1, 0.5).place([x, 0.98, face * thick * 0.44], [0, 0, -0.5 * face], () => m.box(stripe * 0.8, 1.9, 0.12))
    }
    m.paint(AMBER, 0.4, 0, 4).move(0, 0.1, face * thick * 0.42, () => m.box(width, 0.2, 0.2))
  }
  return m.build()
}

/** The steel doors that slam behind the player, at the start of an area and at the end of it. */
export class Gates {
  readonly group = new THREE.Group()
  /** Called when the first door lands, with how far along the road that is. The rules have their own word for the last one. */
  onSlam: (s: number) => void = () => {}
  private readonly geometry = doorModel()
  private readonly paint: PaintMaterial = createPaintMaterial(STRUCTURE_COLORS)
  private readonly entry = this.door()
  private readonly exit = this.door()
  private slammed = false

  private door(): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry, this.paint)
    mesh.matrixAutoUpdate = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    this.group.add(mesh)
    return mesh
  }

  /** Only the story has gates. The first one has already shut behind anyone who comes straight from the road before. */
  lay({ goal, flyingStart }: Race): void {
    this.group.visible = goal.kind === 'delivery'
    this.slammed = flyingStart
  }

  update({ goal, player, track }: Race): void {
    if (goal.kind !== 'delivery') return
    this.paint.paint.uShine.value = 0.6 + darkness() * 0.7
    const fallen = this.slammed ? 1 : clamp01((player.s - ENTRY - LETS_GO) / FALLS_FOR)
    hang(this.entry, ENTRY, fallen)
    hang(this.exit, track.course.length, goal.shut)
    if (fallen < 1 || this.slammed) return
    this.slammed = true
    this.onSlam(ENTRY)
  }

  dispose(): void {
    this.geometry.dispose()
    this.paint.dispose()
  }
}

/** Falls faster and faster, like anything that heavy. */
function hang(door: THREE.Mesh, s: number, fallen: number): void {
  roadMatrix(s, 0, lerp(DOOR.lift, 0, fallen * fallen), door.matrix, true)
  door.matrixWorldNeedsUpdate = true
}
