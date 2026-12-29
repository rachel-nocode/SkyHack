import * as THREE from 'three'
import { BODIES } from '../sim/bodies'
import { clamp, damp } from '../sim/math'
import { isWindingUp, type Rider, type Side } from '../sim/rider'
import type { Rival } from '../sim/rival'
import type { Fighter } from '../sim/roster'
import type { Actor, Blow, RideContext } from './actor'
import { darkness } from './atmosphere'
import { machineModel, tankModel, type Axle, type MachineId, type MachineModel } from './machine-models'
import { createPaintMaterial, type PaintMaterial } from './materials'
import { roadMatrix, roadSpot, type RoadSpot } from './ribbon'
import { createBoxTumble, readBoxTumble, standTumble, type Impact, type Tumble } from './tumble'

/** Metres from the camera where the next simpler model takes over. */
const FARTHEST = [28, 80] as const
const MOST_ROLL = 0.09
/** Radians a second it rolls over with when it goes down. The heavier, the slower. */
const ROLL_OVER: Record<MachineId, number> = { car: 4.4, hauler: 1.9, rig: 1.4 }
const FUEL = ['#ffffff', '#1a1c1f', '#2a2d31', '#8f979e', '#ff7a1a', '#ffd9a0'] as const

const colorsOf = ([paint, accent, trim]: Fighter['colors']): string[] =>
  [paint, trim, '#0b1016', '#0e0f11', '#ff2a18', '#fff1d8', '#aab1b8', accent]

const TURN = new THREE.Matrix4()
const SPIN = new THREE.Matrix4()
const PLACE = new THREE.Matrix4()
const MIDDLE = new THREE.Vector3()
const FORWARD = new THREE.Vector3()
const RIGHT = new THREE.Vector3()
const ROLL = new THREE.Vector3()
const NEVER = new THREE.Matrix4().makeScale(0, 0, 0)

/** A car, a truck or the boss's rig. Drawn from the race's numbers, and left to the crash physics once it goes down. */
export class Machine implements Actor {
  readonly group = new THREE.Group()
  readonly matrix = new THREE.Matrix4()
  readonly spot: RoadSpot = { s: 0, x: 0, h: 0 }
  /** It goes down in one piece. */
  readonly wreckSpot = this.spot
  readonly weaponTip = null
  readonly model: MachineModel
  lean = 0
  crashed = false
  /** 0 to 1, how brightly the lights flash before it swings. */
  alarm = 0
  onImpact: (impact: Impact) => void = () => {}

  private readonly id: MachineId
  private readonly body: THREE.Mesh<THREE.BufferGeometry, PaintMaterial>
  private readonly wheels: THREE.InstancedMesh<THREE.BufferGeometry, PaintMaterial> | null
  private readonly tanks: THREE.Mesh<THREE.BufferGeometry, PaintMaterial>[]
  private readonly wreck: Tumble
  private level = 0
  private yaw = 0
  private pitch = 0
  private bounce = 0
  private bounceSpeed = 0
  private spin = 0
  private rolling = 0
  private flash = 0

  constructor({ colors, style }: Fighter, id: MachineId) {
    this.id = id
    this.model = machineModel(id)
    const paint = createPaintMaterial(colorsOf(colors), { grime: 1.2, motion: 0, fill: 0.34, glossy: true })
    this.body = solid(this.model.body[0], paint)
    this.wheels = this.model.wheel && new THREE.InstancedMesh(this.model.wheel, paint, this.model.axles.length * 2)
    this.tanks = style === 'warlord' ? Array.from({ length: 4 }, () => solid(tankModel(), createPaintMaterial(FUEL, { motion: 0, fill: 0.3 }))) : []
    this.group.add(this.body, ...this.tanks)
    if (this.wheels) {
      this.wheels.frustumCulled = false
      this.wheels.castShadow = true
      this.wheels.receiveShadow = true
      this.group.add(this.wheels)
    }
    this.wreck = createBoxTumble(BODIES[id])
  }

  setDistance(metres: number): void {
    const { body: levels } = this.model
    let { level } = this
    while (level < levels.length - 1 && metres > FARTHEST[level] * 1.08) level += 1
    while (level > 0 && metres < FARTHEST[level - 1] * 0.92) level -= 1
    if (level === this.level) return
    this.level = level
    this.body.geometry = levels[level]
  }

  jolt(side: Side, power: number): void {
    this.lean = clamp(this.lean + side * power * 0.02, -MOST_ROLL * 1.4, MOST_ROLL * 1.4)
  }

  hurt(side: Side, power: number): void {
    this.flash = 1
    this.jolt(side, power)
  }

  land(force: number): void {
    this.bounceSpeed -= force * 0.2
  }

  crash(rider: Rider, { side, shove, lift, overEdge }: Blow): void {
    this.crashed = true
    FORWARD.set(0, 0, -1).transformDirection(this.matrix)
    RIGHT.set(1, 0, 0).transformDirection(this.matrix)
    standTumble(this.wreck, this.matrix)
    this.wreck.launch(
      rider.s,
      FORWARD.clone().multiplyScalar(rider.v * 0.9).addScaledVector(RIGHT, side * shove).add(MIDDLE.set(0, lift, 0)),
      ROLL.copy(FORWARD).multiplyScalar(side * ROLL_OVER[this.id]).addScaledVector(RIGHT, -0.4),
      overEdge,
    )
  }

  recover(): void {
    this.crashed = false
    this.lean = 0
    this.alarm = 0
    this.flash = 0
  }

  /** Only the gang drives these, so there is always a rival behind the wheel. */
  update(rival: Rival, { time, pace }: RideContext, dt: number): void {
    const { paint } = this.body.material
    this.flash = Math.max(0, this.flash - (dt / pace) * 8)
    const winding = !this.crashed && isWindingUp(rival)
    this.alarm = winding ? 0.5 + 0.5 * Math.sin(rival.attack!.time * 34) : damp(this.alarm, 0, 12, dt)
    paint.uHurt.value = this.flash * 0.3
    paint.uShine.value = (this.crashed ? 0.25 : 0.8) + darkness() * 0.5 + this.alarm * 2
    if (this.crashed) this.fall(dt)
    else this.drive(rival, dt)
    this.body.matrix.copy(this.matrix)
    this.body.matrixWorldNeedsUpdate = true
    this.turnWheels(rival, dt)
    this.showTanks(rival, time)
  }

  private fall(dt: number): void {
    this.rolling = damp(this.rolling, 0, 0.7, dt)
    this.wreck.step(dt, this.onImpact)
    readBoxTumble(this.wreck, this.matrix)
    roadSpot(this.wreck.middle(MIDDLE), this.wreck.s, this.spot)
  }

  private drive(rival: Rival, dt: number): void {
    const { s, x, h, v, vx, vh, airborne, state, stateTime } = rival
    // Heavy things lean out of a turn, where a bike leans into it.
    this.lean = damp(this.lean, clamp(-vx * 0.014, -MOST_ROLL, MOST_ROLL), 7, dt)
    this.yaw = damp(this.yaw, -Math.atan2(vx, Math.max(v, 16)) * 0.95, 9, dt)
    this.pitch = damp(this.pitch, clamp(Math.atan2(vh, Math.max(12, v)), -0.3, 0.3), airborne ? 3 : 14, dt)
    this.bounceSpeed += (-this.bounce * 190 - this.bounceSpeed * 13) * dt
    this.bounce = clamp(this.bounce + this.bounceSpeed * dt, -0.16, 0.1)
    this.rolling = v
    const skid = state === 'stagger' ? Math.sin(stateTime * 13) * 0.16 * Math.exp(-stateTime * 2.2) : 0
    roadMatrix(s, x, h, this.matrix)
    this.matrix.multiply(TURN.makeRotationY(this.yaw + skid))
    this.matrix.multiply(TURN.makeRotationX(this.pitch))
    Object.assign(this.spot, { s, x, h })
  }

  /** The body rocks on its springs, but the wheels stay on the road. */
  private turnWheels(rival: Rival, dt: number): void {
    this.spin -= this.rolling * dt
    this.body.matrix.multiply(TURN.makeRotationZ(-this.lean)).multiply(TURN.makeTranslation(0, this.bounce, 0))
    const { wheels } = this
    if (!wheels) return
    const steer = clamp(-rival.vx * 0.03 - this.yaw, -0.45, 0.45)
    this.model.axles.forEach((axle, i) => {
      for (const side of [1, -1] as const) wheels.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), this.wheelAt(axle, side, steer))
    })
    wheels.instanceMatrix.needsUpdate = true
  }

  private wheelAt({ z, outside, radius, steers }: Axle, side: Side, steer: number): THREE.Matrix4 {
    PLACE.makeTranslation(side * outside, radius, z).premultiply(this.matrix)
    PLACE.multiply(TURN.makeRotationY((steers ? steer : 0) + (side === 1 ? 0 : Math.PI)))
    PLACE.multiply(SPIN.makeRotationX((this.spin / radius) * side))
    return PLACE.multiply(TURN.makeScale(radius * 2, radius * 2, radius * 2))
  }

  /** The four fuel tanks glow until they burst. */
  private showTanks(rival: Rival, time: number): void {
    this.tanks.forEach((mesh, i) => {
      const { s, side, health } = rival.tanks[i]
      const full = !this.crashed && health > 0
      mesh.visible = full
      if (!full) return
      mesh.matrix.copy(this.body.matrix).multiply(TURN.makeTranslation(side * (BODIES[this.id].halfWidth - 0.3), 1, -s))
      mesh.matrixWorldNeedsUpdate = true
      mesh.material.paint.uShine.value = 0.6 + 0.4 * Math.sin(time * 5 + i) + this.flash
    })
  }

  dispose(): void {
    this.body.material.dispose()
    this.wheels?.dispose()
    for (const { material } of this.tanks) material.dispose()
  }
}

function solid(geometry: THREE.BufferGeometry, material: PaintMaterial): THREE.Mesh<THREE.BufferGeometry, PaintMaterial> {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.matrixAutoUpdate = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.matrix.copy(NEVER)
  return mesh
}
