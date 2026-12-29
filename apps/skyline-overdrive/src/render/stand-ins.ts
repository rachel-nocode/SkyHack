import * as THREE from 'three'
import { BODIES } from '../sim/bodies'
import { Modeler } from './modeling'
import type { MachineId, MachineSculpture, Sculpture } from './sculptures'
import { buildVehicle } from './traffic-models'

/** Where each colour of an everyday truck goes in the gang's own paint box. */
const SLOTS = [0, 1, 2, 2, 5, 6, 3, 1]

/** Everyday trucks in the gang's colours, on the road until the real ones have been sculpted. */
export function standIn(id: Exclude<MachineId, 'car'>): MachineSculpture {
  const { halfLength } = BODIES[id]
  const tank = new Modeler()
  tank.paint(7, 0.4, 0, 2).ball([0.5, 0.42, 1.1])
  return {
    pieces: everyLevel({ body: repaint(buildVehicle('truck')), wheel: withShade(new Modeler().paint(2, 1).ball([0.01, 0.01, 0.01]).build()), tank: withShade(tank.build()) }),
    axles: [{ z: 0, outside: 0.5, radius: 0.5, steers: false }],
    head: [0.86, 0.86, -halfLength],
    tail: [0.98, 0.78, halfLength],
    hood: [0, 3.5, -halfLength + 1],
  }
}

function repaint(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const surface = geometry.attributes.surface.clone()
  for (let i = 0; i < surface.count; i += 1) {
    const kind = surface.array[i * surface.itemSize]
    surface.array[i * surface.itemSize] = (kind & ~7) | SLOTS[kind & 7]
  }
  return withShade(geometry.clone().setAttribute('surface', surface))
}

/** Nothing on these is hidden from the sky. */
function withShade(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  return geometry.setAttribute('shade', new THREE.BufferAttribute(new Uint8Array(geometry.attributes.position.count * 4), 4, true))
}

const everyLevel = (pieces: Record<string, THREE.BufferGeometry>): Sculpture =>
  Object.fromEntries(Object.entries(pieces).map(([name, geometry]) => [name, [geometry, geometry, geometry]]))
