import * as THREE from 'three'
import type { Vehicle, VehicleKind } from '../sim/traffic'
import { air } from './atmosphere'
import { createPaintMaterial } from './materials'
import { roadMatrix } from './ribbon'
import type { RoadGlow } from './road-glow'
import { buildVehicle, TAIL_LIGHTS, TRAFFIC_COLORS, TRAFFIC_PAINT } from './traffic-models'

const KINDS: readonly VehicleKind[] = ['coupe', 'van', 'truck', 'bus']
const MOST = 12

interface Fleet {
  mesh: THREE.InstancedMesh
  tints: THREE.InstancedBufferAttribute
}

const place = new THREE.Matrix4()
const paints = TRAFFIC_PAINT.map((hex) => new THREE.Color(hex))
const red = new THREE.Color('#ff2010')
const warm = new THREE.Color('#ffe8c4')

/** Draws the ordinary traffic. */
export class TrafficView {
  readonly group = new THREE.Group()
  private readonly material = createPaintMaterial(TRAFFIC_COLORS, { grime: 0.8, motion: 0.4, fill: 0.5, glossy: true })
  private readonly fleets: Record<VehicleKind, Fleet>

  constructor() {
    this.fleets = Object.fromEntries(KINDS.map((kind): [VehicleKind, Fleet] => {
      const geometry = buildVehicle(kind)
      const tints = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute('aTint', tints)
      const mesh = new THREE.InstancedMesh(geometry, this.material, MOST)
      mesh.frustumCulled = false
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.group.add(mesh)
      return [kind, { mesh, tints }]
    })) as Record<VehicleKind, Fleet>
  }

  update(vehicles: readonly Vehicle[], glow: RoadGlow, time: number): void {
    const dark = Math.max(air.uNight.value, air.uStorm.value)
    this.material.paint.uShine.value = 0.7 + dark * 0.5
    for (const kind of KINDS) this.fleets[kind].mesh.count = 0
    for (const vehicle of vehicles) {
      const { mesh, tints } = this.fleets[vehicle.kind]
      if (mesh.count >= MOST) continue
      // A little sway on the suspension.
      const sway = Math.sin(time * 1.7 + vehicle.id * 2.4) * 0.05
      mesh.setMatrixAt(mesh.count, roadMatrix(vehicle.s, vehicle.x + sway, 0, place))
      const { r, g, b } = paints[vehicle.paint % paints.length]
      tints.setXYZ(mesh.count, r, g, b)
      mesh.count += 1
      this.lightRoad(vehicle, glow, dark)
    }
    for (const kind of KINDS) {
      const { mesh, tints } = this.fleets[kind]
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      tints.needsUpdate = true
    }
  }

  private lightRoad({ kind, s, x, halfLength, halfWidth }: Vehicle, glow: RoadGlow, dark: number): void {
    glow.shade(s, x, halfWidth * 2.9, halfLength * 2.35, 0.88)
    if (dark < 0.05) return
    const [apart, , back] = TAIL_LIGHTS[kind]
    const shine = dark * (0.35 + air.uWet.value * 0.6)
    for (const side of [-1, 1]) glow.light('smear', s - back - 2.6, x + side * apart, 0.8, 5, red, shine)
    glow.light('beam', s + back + 9, x, 9, 17, warm, dark * 0.32)
  }

  dispose(): void {
    for (const kind of KINDS) {
      this.fleets[kind].mesh.geometry.dispose()
      this.fleets[kind].mesh.dispose()
    }
    this.material.dispose()
  }
}
