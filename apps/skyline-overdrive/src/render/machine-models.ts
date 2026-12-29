import type * as THREE from 'three'
import type { RideId } from '../sim/bodies'
import { Modeler } from './modeling'
import { buildVehicle } from './traffic-models'

export type MachineId = Exclude<RideId, 'bike'>

export interface Axle {
  /** Metres behind the middle. */
  z: number
  /** From the middle to the outside of the tyre. */
  outside: number
  radius: number
  steers?: boolean
}

/** What the game needs to know about a car or a truck. It stands at the origin facing -Z. */
export interface MachineModel {
  /** From close up to far away. */
  body: readonly THREE.BufferGeometry[]
  /** A right-hand wheel one metre high, facing +X. */
  wheel: THREE.BufferGeometry | null
  axles: readonly Axle[]
  /** The right-hand lights, as [x, h, z]. */
  head: readonly [number, number, number]
  tail: readonly [number, number, number]
  /** Where it smokes once it has taken a beating. */
  hood: readonly [number, number, number]
}

const tank = (): THREE.BufferGeometry => {
  const m = new Modeler()
  m.paint(4, 0.4, 0, 4).ball([0.5, 0.42, 1.1])
  return m.build()
}

let models: Record<MachineId, MachineModel> | null = null
let fuel: THREE.BufferGeometry | null = null

/** Built on first use, and kept for good: every area after the first has something on four wheels. */
export function machineModel(id: MachineId): MachineModel {
  models ??= {
    car: { body: [buildVehicle('coupe')], wheel: null, axles: [], head: [0.6, 0.6, -2.2], tail: [0.62, 0.7, 2.25], hood: [0, 0.85, -1.4] },
    hauler: { body: [buildVehicle('truck')], wheel: null, axles: [], head: [0.86, 0.86, -5.2], tail: [0.98, 0.78, 5.2], hood: [0, 3.4, -4.6] },
    rig: { body: [buildVehicle('truck')], wheel: null, axles: [], head: [0.86, 0.86, -7.3], tail: [0.98, 0.78, 7.3], hood: [0, 3.6, -5] },
  }
  return models[id]
}

export function tankModel(): THREE.BufferGeometry {
  fuel ??= tank()
  return fuel
}
