import * as THREE from 'three'
import type { Flung, Traffic, Vehicle, VehicleKind } from '../sim/traffic'
import type { Effects } from './act'
import { air, darkness } from './atmosphere'
import { vehicleColors } from './bike-model'
import { levelAt, VEHICLE_LENGTHS } from './levels'
import { createPaintMaterial } from './materials'
import { roadMatrix, type RoadSpot } from './ribbon'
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
const TURN = new THREE.Matrix4()
const SPOT = new THREE.Vector3()
/**
 * How something that was sent flying goes: metres a second sideways and up, how hard it falls, how fast it rolls and
 * turns over, and how fast its lights go out. Still burning, they would flash right in front of the camera.
 */
const FLIGHT = { out: 13, up: 8.5, fall: 7.5, roll: 3.4, flip: 2.1, fade: 9 } as const

export const paintOf = ({ paint }: Vehicle): THREE.Color => PAINTS[paint % PAINTS.length]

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
    const tints = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage)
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

  update({ vehicles, flung }: Traffic, eye: THREE.Vector3, { glow, sparks }: Effects, time: number, dt: number): void {
    const dark = darkness()
    this.material.paint.uShine.value = 0.7 + dark * 0.5
    for (const { mesh } of this.all) mesh.count = 0
    for (const vehicle of vehicles) {
      // A little sway on the suspension.
      const sway = Math.sin(time * 1.7 + vehicle.id * 2.4) * 0.05
      this.draw(vehicle, roadMatrix(vehicle.s, vehicle.x + sway, 0, PLACE), eye, 1)
      this.lightRoad(vehicle, glow, dark)
    }
    for (const each of flung) {
      const spot = inFlight(each)
      this.draw(each.vehicle, tumbling(each, spot), eye, Math.exp(-FLIGHT.fade * each.age))
      sparks.smoulder(spot, each.vehicle.v, dt, 1, each.vehicle.height / 2)
    }
    for (const { mesh, tints } of this.all) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      tints.needsUpdate = true
    }
  }

  /** `lights` goes from 1, as bright as they get, to 0. */
  private draw(vehicle: Vehicle, place: THREE.Matrix4, eye: THREE.Vector3, lights: number): void {
    const { kind, halfLength } = vehicle
    const lengths = SPOT.setFromMatrixPosition(place).distanceTo(eye) / (halfLength * 2)
    const { mesh, tints } = this.fleets[kind][levelAt(lengths, VEHICLE_LENGTHS, this.sharpest)]
    if (mesh.count >= MOST) return
    mesh.setMatrixAt(mesh.count, place)
    const { r, g, b } = paintOf(vehicle)
    tints.setXYZW(mesh.count, r, g, b, lights)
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

/** The middle of something that was sent flying: over the barrier, and down into the clouds. */
const inFlight = ({ vehicle: { s, x, height }, side, age }: Flung): RoadSpot =>
  ({ s, x: x + side * FLIGHT.out * age, h: (FLIGHT.up - FLIGHT.fall * age) * age + height / 2 })

/** End over end, around its middle. */
function tumbling({ vehicle, side, age }: Flung, { s, x, h }: RoadSpot): THREE.Matrix4 {
  roadMatrix(s, x, h, PLACE)
  PLACE.multiply(TURN.makeRotationZ(-side * FLIGHT.roll * age)).multiply(TURN.makeRotationX(FLIGHT.flip * age))
  return PLACE.multiply(TURN.makeTranslation(0, -vehicle.height / 2, 0))
}
