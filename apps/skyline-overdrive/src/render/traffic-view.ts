import * as THREE from 'three'
import type { Vehicle, VehicleKind } from '../sim/traffic'
import { air, darkness } from './atmosphere'
import { vehicleColors } from './bike-model'
import { levelAt, VEHICLE_LENGTHS } from './levels'
import { createPaintMaterial } from './materials'
import { roadMatrix } from './ribbon'
import type { RoadGlow } from './road-glow'
import type { Sculpture } from './sculptures'

/** Paint for the bodywork, one colour for each vehicle. Muted, so the racers always stand out. */
const PAINTS = [
  '#d9dcde', '#8d959c', '#3a4048', '#7a2a26', '#27406b', '#2d5c59', '#a98743', '#5c6b58', '#b9b2a4', '#4a3f57',
].map((hex) => new THREE.Color(hex))
/** Stripes, and the cabs of the lorries. The bodywork itself is repainted for every copy. */
const COLORS = vehicleColors('#ffffff', '#b8543f', '#3d6f6d')
/** Where the tail lights shine from: half the gap between them, and how far back they are. */
const TAIL_LIGHTS: Record<VehicleKind, readonly [number, number]> = { coupe: [0.6, 2.2], van: [0.95, 2.6], truck: [0.98, 6.2], bus: [1.12, 5.6] }
const KINDS = Object.keys(TAIL_LIGHTS) as VehicleKind[]
const MOST = 12

const RED = new THREE.Color('#ff2010')
const WARM = new THREE.Color('#ffe8c4')
const PLACE = new THREE.Matrix4()
const SPOT = new THREE.Vector3()

/** Every vehicle of one kind that is drawn with the same amount of detail. */
interface Fleet {
  mesh: THREE.InstancedMesh
  tints: THREE.InstancedBufferAttribute
}

/** Draws the ordinary traffic. */
export class TrafficView {
  readonly group = new THREE.Group()
  private readonly material = createPaintMaterial(COLORS, { grime: 0.8, motion: 0.4, fill: 0.5, glossy: true, sculpted: true })
  /** For each kind, from the sharpest model to the simplest. */
  private readonly fleets: Record<VehicleKind, readonly Fleet[]>
  private readonly sharpest: number

  constructor(models: Sculpture, simple: boolean) {
    this.sharpest = simple ? 1 : 0
    this.fleets = Object.fromEntries(KINDS.map((kind) => [kind, models[kind].map((geometry) => this.gather(geometry))])) as Record<VehicleKind, Fleet[]>
  }

  private gather(geometry: THREE.BufferGeometry): Fleet {
    const tints = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aTint', tints)
    const mesh = new THREE.InstancedMesh(geometry, this.material, MOST)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    this.group.add(mesh)
    return { mesh, tints }
  }

  private get all(): Fleet[] {
    return Object.values(this.fleets).flat()
  }

  update(vehicles: readonly Vehicle[], eye: THREE.Vector3, glow: RoadGlow, time: number): void {
    const dark = darkness()
    this.material.paint.uShine.value = 0.7 + dark * 0.5
    for (const { mesh } of this.all) mesh.count = 0
    for (const vehicle of vehicles) {
      this.draw(vehicle, eye, time)
      this.lightRoad(vehicle, glow, dark)
    }
    for (const { mesh, tints } of this.all) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      tints.needsUpdate = true
    }
  }

  private draw({ id, kind, s, x, halfLength, paint }: Vehicle, eye: THREE.Vector3, time: number): void {
    // A little sway on the suspension.
    const sway = Math.sin(time * 1.7 + id * 2.4) * 0.05
    const lengths = SPOT.setFromMatrixPosition(roadMatrix(s, x + sway, 0, PLACE)).distanceTo(eye) / (halfLength * 2)
    const { mesh, tints } = this.fleets[kind][levelAt(lengths, VEHICLE_LENGTHS, this.sharpest)]
    if (mesh.count >= MOST) return
    mesh.setMatrixAt(mesh.count, PLACE)
    PAINTS[paint % PAINTS.length].toArray(tints.array, mesh.count * 3)
    mesh.count += 1
  }

  private lightRoad({ kind, s, x, halfLength, halfWidth }: Vehicle, glow: RoadGlow, dark: number): void {
    glow.shade(s, x, halfWidth * 2.9, halfLength * 2.35, 0.88)
    if (dark < 0.05) return
    const [apart, back] = TAIL_LIGHTS[kind]
    const shine = dark * (0.35 + air.uWet.value * 0.6)
    for (const side of [-1, 1]) glow.light('smear', s - back - 2.6, x + side * apart, 0.8, 5, RED, shine)
    glow.light('beam', s + back + 9, x, 9, 17, WARM, dark * 0.32)
  }

  dispose(): void {
    for (const { mesh } of this.all) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    this.material.dispose()
  }
}
