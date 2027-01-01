import * as THREE from 'three'
import { TAU } from '../sim/math'
import { FRONT_AXLE, REAR_AXLE } from './bike-model'
import { createPaintMaterial } from './materials'
import { Modeler } from './modeling'
import type { Racer } from './racer'

/** The steel that some powers bolt on: teeth on the wheels, and boots that nobody wants to meet. */

const [STEEL, DARK, LIGHT] = [0, 1, 2]
const COLORS = (light: string) => ['#b9c1c8', '#20242a', light]
/** Where the teeth start, in metres from the middle of the bike: outside of everything that holds the wheel. */
const HUB = 0.125
const BLADES = 3

/** Everything that turns with one wheel, around the X axis. */
function buildTeeth(): THREE.BufferGeometry {
  const m = new Modeler()
  m.mirror(() => m.move(HUB, 0, 0, () => {
    m.paint(DARK, 0.45, 0.8).spin([[0.001, -0.02], [0.07, -0.02], [0.082, -0.005], [0.082, 0.03], [0.064, 0.048], [0.001, 0.05]], 20)
    m.paint(LIGHT, 0.4, 0, 5).spin([[0.0835, 0.004], [0.0835, 0.018]], 20)
    // A long spike in the middle, and sickles around it that cut backwards.
    m.paint(STEEL, 0.22, 1).spin([[0.05, 0.046], [0.044, 0.1], [0.026, 0.24], [0.001, 0.4]], 16)
    for (let i = 0; i < BLADES; i += 1) {
      m.place([0.03, 0, 0], [(i / BLADES) * TAU, 0, 0], () => m.place([0, 0, 0], [0, 0, -0.5], () =>
        m.plate([[-0.035, 0.05], [0.03, 0.05], [0.052, 0.13], [0.11, 0.235], [0.02, 0.17], [-0.03, 0.1]], 0.014)))
    }
  }))
  return m.build()
}

/** A cap of steel around a boot that points along -Z, with its ankle at 0. */
function buildCap(): THREE.BufferGeometry {
  const m = new Modeler()
  m.paint(STEEL, 0.24, 1).loft([
    { z: -0.305, y: -0.03, halfWidth: 0.026, halfHeight: 0.018, square: 2.6 }, { z: -0.285, y: -0.026, halfWidth: 0.046, halfHeight: 0.034, square: 2.8 },
    { z: -0.235, y: -0.02, halfWidth: 0.058, halfHeight: 0.046, square: 3 }, { z: -0.16, y: -0.01, halfWidth: 0.06, halfHeight: 0.056, square: 3 },
  ], 20)
  m.paint(LIGHT, 0.4, 0, 4).loft([
    { z: -0.162, y: -0.01, halfWidth: 0.0615, halfHeight: 0.0575, square: 3 }, { z: -0.15, y: -0.01, halfWidth: 0.0615, halfHeight: 0.0575, square: 3 },
  ], 20)
  // A plate around the heel
  m.paint(STEEL, 0.28, 1).loft([
    { z: 0.0, y: -0.035, halfWidth: 0.05, halfHeight: 0.036, square: 3 }, { z: 0.062, y: -0.035, halfWidth: 0.05, halfHeight: 0.036, square: 3 },
    { z: 0.078, y: -0.035, halfWidth: 0.036, halfHeight: 0.026, square: 3 },
  ], 18)
  return m.build()
}

/** Scythes on both wheels, for somebody with spikes. */
export class WheelTeeth {
  readonly group = new THREE.Group()
  private readonly shape = buildTeeth()
  private readonly paint: ReturnType<typeof createPaintMaterial>
  private readonly wheels: readonly THREE.Mesh[]

  constructor(light: string) {
    this.paint = createPaintMaterial(COLORS(light), { grime: 0.3, motion: 0, glossy: true })
    this.wheels = [FRONT_AXLE, REAR_AXLE].map((axle) => {
      const mesh = new THREE.Mesh(this.shape, this.paint)
      mesh.castShadow = true
      mesh.position.copy(axle)
      return mesh
    })
    this.group.add(...this.wheels)
    this.group.visible = false
  }

  /** `v` is how fast the bike goes, in metres a second. */
  turn(v: number, dt: number): void {
    for (const wheel of this.wheels) wheel.rotation.x = (wheel.rotation.x - (v * dt) / wheel.position.y) % TAU
  }

  dispose(): void {
    this.shape.dispose()
    this.paint.dispose()
  }
}

/** Steel over the toes and the heels of whoever kicks with it. */
export class SteelBoots {
  readonly group = new THREE.Group()
  private readonly shape = buildCap()
  private readonly paint: ReturnType<typeof createPaintMaterial>
  private readonly caps: readonly THREE.Mesh[]

  constructor(light: string) {
    this.paint = createPaintMaterial(COLORS(light), { grime: 0.3, motion: 0, glossy: true })
    this.caps = [0, 1].map(() => {
      const mesh = new THREE.Mesh(this.shape, this.paint)
      mesh.castShadow = true
      mesh.matrixAutoUpdate = false
      return mesh
    })
    this.group.add(...this.caps)
    this.group.visible = false
  }

  follow({ joints }: Racer): void {
    for (const [i, side] of (['L', 'R'] as const).entries()) {
      const [ankle, toe, knee] = [joints[`ankle${side}`], joints[`toe${side}`], joints[`knee${side}`]]
      BACK.subVectors(ankle, toe).normalize()
      ACROSS.subVectors(knee, ankle).cross(BACK).normalize()
      this.caps[i].matrix.makeBasis(ACROSS, UP.crossVectors(BACK, ACROSS), BACK).setPosition(ankle)
      this.caps[i].matrixWorldNeedsUpdate = true
    }
  }

  dispose(): void {
    this.shape.dispose()
    this.paint.dispose()
  }
}

const BACK = new THREE.Vector3()
const ACROSS = new THREE.Vector3()
const UP = new THREE.Vector3()
