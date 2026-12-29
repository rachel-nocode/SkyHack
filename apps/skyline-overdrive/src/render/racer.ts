import * as THREE from 'three'
import { clamp, damp, smoothstep } from '../sim/math'
import { moveLength, type WeaponId } from '../sim/moves'
import type { Rider, Side } from '../sim/rider'
import { curvatureAt } from '../sim/track'
import { bikeColors, createSmear, FRONT_AXLE, REAR_AXLE, STEER_AXIS, STEER_TOP } from './bike-model'
import type { Look } from './cast'
import { paintBikeLivery, paintSuitLivery } from './livery'
import { createPaintMaterial, type PaintMaterial } from './materials'
import { RiderPose, type PoseInput } from './pose'
import { roadMatrix, roadSpot, type RoadSpot } from './ribbon'
import { suitColors } from './rider-model'
import type { Sculptures } from './sculptures'
import { createAim, createJoints, createSkeleton, JOINTS, poseBones, type Aim, type Joints } from './skeleton'
import { Streamers } from './streamers'
import {
  createBikeTumble, createRagdoll, readBikeTumble, readRagdoll, setBikeTumble, setTumble, type Impact,
} from './tumble'
import { buildWeapon, CHAIN_LINKS, WEAPON_COLORS, WEAPON_LENGTH } from './weapon-model'

/** Models every racer shares. Only paint and body shape differ. */
export interface Garage extends Sculptures {
  /** The sharpest models this device should draw: 0 is for close-ups, 1 is simpler. */
  sharpest: number
  smear: ReturnType<typeof createSmear>
  weapons: Record<WeaponId, THREE.BufferGeometry>
  weaponPaint: PaintMaterial
}

export function createGarage(sculptures: Sculptures, sharpest: number): Garage {
  return {
    ...sculptures,
    sharpest,
    smear: createSmear(),
    weapons: { pipe: buildWeapon('pipe'), hammer: buildWeapon('hammer'), chain: buildWeapon('chain'), blade: buildWeapon('blade') },
    weaponPaint: createPaintMaterial(WEAPON_COLORS, { grime: 1, motion: 0, glossy: true }),
  }
}

/** Metres from the camera where the next simpler model takes over. */
const FARTHEST = [12, 36] as const

/** What the race is doing around this rider, beyond the rider's own numbers. */
export interface RideContext {
  boosting: boolean
  braking: boolean
  steer: number
  guarding: boolean
  cheer: number
  time: number
  /** How fast race time runs: below 1 in slow motion. */
  pace: number
}

export interface Crash {
  side: Side
  /** Metres a second sideways and up. */
  shove: number
  lift: number
  overEdge: boolean
}

interface Wheel {
  spokes: THREE.Mesh
  disc: THREE.Mesh
  smear: THREE.Mesh
  radius: number
}

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const MAX_LEAN = 0.86
/** Riders usually have the sun behind them, so they carry a little light of their own. */
const FILL = 0.3

/** One rider and bike, drawn from the race's numbers and thrown about when they crash. */
export class Racer {
  readonly group = new THREE.Group()
  /** The bike's place in the world this frame. */
  readonly matrix = new THREE.Matrix4()
  readonly pose = new RiderPose()
  /** World positions of the rider's joints this frame. */
  readonly joints: Joints = createJoints()
  readonly weaponTip = v()
  readonly weaponGrip = v()
  readonly look: Look
  /** Where the rider's body is on the road. In a crash this leaves the bike behind. */
  readonly spot: RoadSpot = { s: 0, x: 0, h: 0 }
  /** Where the bike is once the two have come apart. */
  readonly wreckSpot: RoadSpot = { s: 0, x: 0, h: 0 }
  lean = 0
  crashed = false
  onImpact: (impact: Impact, bike: boolean) => void = () => {}

  private readonly aim: Aim = createAim()
  private readonly bike = new THREE.Group()
  private readonly steering = new THREE.Group()
  private readonly wheels: Wheel[]
  /** Every sculpted piece of the bike, by its name in the sculpture. */
  private readonly pieces: Record<string, THREE.Mesh> = {}
  /** The rider, and whatever is bolted to their helmet, at each level of detail. */
  private readonly figure: Array<{ mesh: THREE.SkinnedMesh; levels: THREE.BufferGeometry[] }>
  private level: number
  private readonly bones: THREE.Matrix4[]
  private readonly bikePaint: PaintMaterial
  private readonly suitPaint: PaintMaterial
  private readonly weapon: THREE.Mesh
  private readonly chain: THREE.InstancedMesh
  private readonly garage: Garage
  private readonly streamers: Streamers | null
  private readonly ragdoll = createRagdoll()
  private readonly wreck = createBikeTumble()
  private holding: WeaponId | null = null
  private yaw = 0
  private pitch = 0
  private wheelie = 0
  private bounce = 0
  private bounceSpeed = 0
  private spin = 0
  /** How fast the wheels turn, in metres a second at the tread. */
  private rolling = 0
  private flash = 0
  private blinking = 0

  constructor(look: Look, garage: Garage, canvasSize: number) {
    this.look = look
    this.garage = garage
    const { livery, shape } = look
    this.level = garage.sharpest
    this.bikePaint = createPaintMaterial(bikeColors(livery.paint, livery.accent), { grime: 0.5, motion: 0, decal: 'bike', fill: FILL, glossy: true, sculpted: true })
    this.bikePaint.paint.uDecal.value = paintBikeLivery(livery, canvasSize)
    this.suitPaint = createPaintMaterial(suitColors(livery.paint, livery.accent, livery.suit), { grime: 0.6, motion: 0, decal: 'suit', fill: FILL, glossy: true, sculpted: true })
    this.suitPaint.paint.uDecal.value = paintSuitLivery(livery, garage.rider.canvas, canvasSize)

    this.bike.matrixAutoUpdate = false
    this.bike.add(this.piece('body'), this.steering)
    this.steering.add(this.piece('steering'))
    this.wheels = [this.addWheel(this.steering, 'front', FRONT_AXLE), this.addWheel(this.bike, 'rear', REAR_AXLE)]

    const { pieces, pose } = garage.rider
    const skeleton = createSkeleton(pose, shape.bulk)
    this.bones = skeleton.bones.map((bone) => bone.matrixWorld)
    this.figure = [pieces.body, pieces[`crest.${shape.crest}`]].map((levels) => ({ mesh: skinned(levels[this.level], this.suitPaint, skeleton), levels }))

    this.weapon = solid(garage.weapons.pipe, garage.weaponPaint)
    this.weapon.matrixAutoUpdate = false
    this.chain = new THREE.InstancedMesh(garage.weapons.chain, garage.weaponPaint, CHAIN_LINKS)
    this.chain.frustumCulled = false
    this.chain.castShadow = true
    this.streamers = look.streamers ? new Streamers(livery.accent, look.streamers) : null
    this.group.add(this.bike, ...this.figure.map(({ mesh }) => mesh), this.weapon, this.chain)
    if (this.streamers) this.group.add(this.streamers.mesh)
  }

  /** Swaps in simpler models as a rider gets smaller on screen, and drops the shadow at the end. */
  setDistance(metres: number): void {
    const { garage } = this
    let { level } = this
    // The gap between the two limits stops models flickering back and forth.
    while (level < FARTHEST.length && metres > FARTHEST[level] * 1.08) level += 1
    while (level > garage.sharpest && metres < FARTHEST[level - 1] * 0.92) level -= 1
    if (level === this.level) return
    this.level = level
    for (const [name, mesh] of Object.entries(this.pieces)) this.shape(name, mesh)
    for (const { mesh, levels } of this.figure) mesh.geometry = levels[level]
    const shadow = level < FARTHEST.length
    for (const mesh of [...Object.values(this.pieces), ...this.figure.map(({ mesh }) => mesh), this.weapon, this.chain]) mesh.castShadow = shadow
  }

  private piece(name: string): THREE.Mesh {
    const mesh = solid(this.garage.bike[name][0], this.bikePaint)
    this.shape(name, mesh)
    this.pieces[name] = mesh
    return mesh
  }

  /** Small parts have no simple version. Far away they are left out. */
  private shape(name: string, mesh: THREE.Mesh): void {
    const geometry = this.garage.bike[name][this.level]
    mesh.visible = geometry !== undefined
    if (geometry) mesh.geometry = geometry
  }

  private addWheel(parent: THREE.Group, name: 'front' | 'rear', axle: THREE.Vector3): Wheel {
    const [tyre, spokes, disc] = ['tyre', 'spokes', 'disc'].map((part) => this.piece(`${name}.${part}`))
    const smear = this.garage.smear.clone()
    for (const mesh of [tyre, spokes, disc, smear]) {
      mesh.position.copy(axle)
      parent.add(mesh)
    }
    return { spokes, disc, smear, radius: axle.y }
  }

  /** A white flash when hit. */
  hurt(side: Side, power: number): void {
    this.flash = 1
    this.pose.jolt(side, power)
  }

  /** Flickers for a while, to show that nothing can hurt this rider yet. */
  blink(seconds: number): void {
    this.blinking = seconds
  }

  land(force: number): void {
    this.bounceSpeed -= force * 0.24
    this.pose.land(Math.min(4, force * 0.22))
  }

  /** Lets go of the bars. From here the crash physics drive both the rider and the bike. */
  crash(rider: Rider, { side, shove, lift, overEdge }: Crash): void {
    this.crashed = true
    const { matrix } = this
    const forward = v(0, 0, -1).transformDirection(matrix)
    const right = v(1, 0, 0).transformDirection(matrix)
    setTumble(this.ragdoll, JOINTS.map((id) => this.joints[id]))
    this.ragdoll.launch(
      rider.s,
      forward.clone().multiplyScalar(rider.v * 0.86).addScaledVector(right, side * shove).add(v(0, lift, 0)),
      forward.clone().multiplyScalar(side * 7).addScaledVector(right, -4),
      overEdge,
    )
    setBikeTumble(this.wreck, matrix)
    this.wreck.launch(
      rider.s,
      forward.clone().multiplyScalar(rider.v * 0.93).addScaledVector(right, side * shove * 0.55).add(v(0, lift * 0.35, 0)),
      forward.clone().multiplyScalar(side * 5).add(v(0, side * -3.5, 0)),
      overEdge,
    )
  }

  recover(): void {
    this.crashed = false
    this.blinking = 0
    this.lean = 0
  }

  /** `dt` is race time, so slow motion slows the bodies too. */
  update(rider: Rider, context: RideContext, dt: number): void {
    // In real time, or slow motion would leave a rider white for the best part of a second.
    this.flash = Math.max(0, this.flash - (dt / context.pace) * 9)
    this.blinking = Math.max(0, this.blinking - dt)
    const blink = this.blinking > 0 ? 0.1 + 0.1 * Math.sin(context.time * 34) : 0
    this.bikePaint.paint.uHurt.value = this.flash * 0.18 + blink
    this.suitPaint.paint.uHurt.value = this.flash * 0.42 + blink
    if (this.crashed) this.updateCrash(context.pace, dt)
    else this.updateRide(rider, context, dt)
    poseBones(this.joints, this.aim, this.bones)
    this.updateWeapon(rider.weapon)
    this.updateStreamers(rider, context.time, dt)
    if (this.crashed) {
      roadSpot(this.ragdoll.middle(ALONG), this.ragdoll.s, this.spot)
      roadSpot(this.wreck.middle(ALONG), this.wreck.s, this.wreckSpot)
    } else {
      Object.assign(this.spot, { s: rider.s, x: rider.x, h: rider.h })
    }
  }

  private updateCrash(pace: number, dt: number): void {
    this.rolling = damp(this.rolling, 0, 0.8, dt)
    this.spinWheels(pace, dt)
    this.ragdoll.step(dt, (impact) => this.onImpact(impact, false))
    this.wreck.step(dt, (impact) => this.onImpact(impact, true))
    readRagdoll(this.ragdoll, this.joints)
    readBikeTumble(this.wreck, this.matrix)
    this.bike.matrix.copy(this.matrix)
    this.bike.matrixWorldNeedsUpdate = true
    const { joints: j, aim } = this
    // With nobody aiming the head, it follows the chest.
    aim.face.crossVectors(ALONG.subVectors(j.neck, j.waist), ACROSS.subVectors(j.shoulderR, j.shoulderL)).normalize()
    aim.fistL.copy(aim.face)
    aim.fistR.copy(aim.face)
  }

  private updateRide(rider: Rider, context: RideContext, dt: number): void {
    const bend = curvatureAt(rider.s)
    const leanGoal = rider.airborne
      ? rider.vx * 0.035
      : clamp(rider.vx * 0.052 + bend * rider.v * rider.v * 0.045, -MAX_LEAN, MAX_LEAN)
    this.lean = damp(this.lean, rider.state === 'stagger' ? leanGoal * 1.2 : leanGoal, 10, dt)
    this.yaw = damp(this.yaw, -Math.atan2(rider.vx, Math.max(rider.v, 16)) * 0.85, 11, dt)
    this.wheelie = damp(this.wheelie, context.boosting && rider.v < 76 ? 0.16 : context.braking ? -0.06 : 0, context.boosting ? 4 : 6, dt)
    this.pitch = damp(this.pitch, clamp(Math.atan2(rider.vh, Math.max(12, rider.v)), -0.3, 0.4), rider.airborne ? 6 : 16, dt)
    this.bounceSpeed += (-this.bounce * 260 - this.bounceSpeed * 17) * dt
    this.bounce = clamp(this.bounce + this.bounceSpeed * dt, -0.13, 0.07)

    this.placeBike(rider)
    this.turnWheels(rider, context, dt)

    this.pose.update(this.poseInput(rider, context), dt)
    const { joints, aim, pose, matrix } = this
    for (const id of JOINTS) joints[id].copy(pose.joints[id]).applyMatrix4(matrix)
    for (const id of ['face', 'fistL', 'fistR'] as const) aim[id].copy(pose.aim[id]).transformDirection(matrix)
  }

  private placeBike(rider: Rider): void {
    const { matrix, wheelie, pitch, bounce } = this
    roadMatrix(rider.s, rider.x, rider.h, matrix)
    matrix.multiply(TURN.makeRotationY(this.yaw))
    const tilt = pitch + wheelie
    // Nose up pivots on the back wheel, nose down on the front.
    const pivot = tilt > 0 ? REAR_AXLE.z : FRONT_AXLE.z
    const wobble = rider.state === 'stagger' ? Math.sin(rider.stateTime * 38) * 0.14 * Math.exp(-rider.stateTime * 5) : 0
    matrix.multiply(TURN.makeRotationZ(-this.lean + wobble))
    matrix.multiply(TURN.makeTranslation(0, 0, pivot))
    matrix.multiply(TURN.makeRotationX(tilt))
    matrix.multiply(TURN.makeTranslation(0, bounce, -pivot))
    this.bike.matrix.copy(matrix)
    this.bike.matrixWorldNeedsUpdate = true
  }

  private turnWheels(rider: Rider, context: RideContext, dt: number): void {
    const angle = clamp(-context.steer * 0.1 - this.lean * 0.1, -0.3, 0.3)
    this.steering.quaternion.setFromAxisAngle(STEER_AXIS, angle)
    this.steering.position.copy(STEER_TOP).sub(ALONG.copy(STEER_TOP).applyQuaternion(this.steering.quaternion))
    this.rolling = rider.v
    this.spinWheels(context.pace, dt)
  }

  /** Spokes smear once they turn too fast to follow. Slow motion brings them back. */
  private spinWheels(pace: number, dt: number): void {
    this.spin -= this.rolling * dt
    const fast = this.rolling * pace > 20
    for (const { spokes, disc, smear, radius } of this.wheels) {
      spokes.rotation.x = disc.rotation.x = this.spin / radius
      spokes.visible = !fast
      smear.visible = fast
    }
  }

  private poseInput(rider: Rider, context: RideContext): PoseInput {
    const { attack } = rider
    let swing: PoseInput['attack'] = null
    if (attack) {
      const { windup, active } = attack.move
      const { time } = attack
      const phase = time < windup ? 'windup' : time < windup + active ? 'active' : 'recover'
      const start = phase === 'windup' ? 0 : phase === 'active' ? windup : windup + active
      const length = phase === 'windup' ? windup : phase === 'active' ? active : moveLength(attack.move) - start
      swing = { kind: attack.kind, side: attack.side, step: attack.step, phase, t: clamp((time - start) / length, 0, 1), heavy: attack.move.heavy }
    }
    return {
      speed: rider.v,
      lean: this.lean,
      steer: context.steer,
      boosting: context.boosting,
      braking: context.braking,
      airborne: rider.airborne,
      parked: 1 - smoothstep(0, 7, rider.v),
      attack: swing,
      weapon: rider.weapon,
      staggered: rider.state === 'stagger',
      guarding: context.guarding ? 1 : 0,
      cheer: context.cheer,
    }
  }

  private updateWeapon(id: WeaponId): void {
    if (id !== this.holding) {
      this.holding = id
      this.weapon.geometry = this.garage.weapons[id]
      this.weapon.visible = id !== 'chain'
      this.chain.visible = id === 'chain'
    }
    const { joints, pose, matrix, weaponGrip, weaponTip } = this
    // Nobody passes a weapon across in the middle of a crash.
    weaponGrip.lerpVectors(joints.handL, joints.handR, ((this.crashed ? pose.hand : pose.carry) + 1) / 2)
    if (this.crashed) ALONG.subVectors(weaponGrip, pose.hand === 1 ? joints.elbowR : joints.elbowL).normalize()
    else ALONG.copy(pose.weapon).transformDirection(matrix)
    if (id === 'chain') {
      this.layChain(ALONG)
      return
    }
    weaponTip.copy(weaponGrip).addScaledVector(ALONG, WEAPON_LENGTH[id])
    aimMatrix(this.weapon.matrix, weaponGrip, ALONG, ACROSS.set(0, 1, 0))
    this.weapon.matrixWorldNeedsUpdate = true
  }

  /** Lays the links along a curve: hanging and trailing at rest, whipping round in a swing. */
  private layChain(direction: THREE.Vector3): void {
    const { pose, matrix, weaponGrip, weaponTip, chain } = this
    const swinging = this.crashed ? 0 : pose.swinging
    weaponTip.copy(weaponGrip)
    for (let i = 0; i < CHAIN_LINKS; i += 1) {
      const t = i / CHAIN_LINKS
      const angle = pose.whirl - i * 0.13
      NEXT.set(pose.hand * 0.12, -1 + t * 0.75, 0.25 + t * 1.1 + Math.sin(pose.whirl + i) * 0.05).normalize()
      NEXT.lerp(ACROSS.set(Math.cos(angle), 0.08 - t * 0.14, Math.sin(angle)), swinging).normalize()
      if (this.crashed) NEXT.copy(direction).lerp(ACROSS.set(0, -1, 0), t)
      else NEXT.transformDirection(matrix)
      aimMatrix(TURN, weaponTip, NEXT, ACROSS.set(i % 2, 1 - (i % 2), 0.01))
      chain.setMatrixAt(i, TURN)
      weaponTip.addScaledVector(NEXT, 0.112 + swinging * 0.03)
    }
    chain.instanceMatrix.needsUpdate = true
  }

  private updateStreamers(rider: Rider, time: number, dt: number): void {
    if (!this.streamers) return
    const { joints: j, aim } = this
    ACROSS.subVectors(j.shoulderR, j.shoulderL).normalize()
    UPWARD.subVectors(j.neck, j.waist).normalize()
    // Tied to the back of the aero hump, clear of the leathers.
    ALONG.crossVectors(ACROSS, UPWARD).multiplyScalar(0.125).add(j.neck)
    // Moving air streams the cloth backwards. When the body stops, it hangs.
    const speed = this.crashed ? 6 : rider.v
    NEXT.copy(aim.face).setY(0).normalize().multiplyScalar(-clamp(speed / 26, 0.05, 1))
    if (!this.crashed) NEXT.addScaledVector(ACROSS, clamp(-rider.vx * 0.03, -0.4, 0.4))
    this.streamers.update(ALONG, ACROSS, UPWARD, NEXT, time, dt)
  }

  dispose(): void {
    this.bikePaint.paint.uDecal.value?.dispose()
    this.suitPaint.paint.uDecal.value?.dispose()
    this.bikePaint.dispose()
    this.suitPaint.dispose()
    this.chain.dispose()
    this.streamers?.dispose()
  }
}

const TURN = new THREE.Matrix4()
const ALONG = v()
const ACROSS = v()
const UPWARD = v()
const NEXT = v()
const X = v()
const Y = v()
const Z = v()

function solid(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** A mesh that bends with a skeleton. */
function skinned(geometry: THREE.BufferGeometry, material: THREE.Material, skeleton: THREE.Skeleton): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geometry, material)
  mesh.bind(skeleton, new THREE.Matrix4())
  mesh.castShadow = true
  mesh.receiveShadow = true
  // Bones move it far from where it was sculpted, so the renderer must not try to work out where it is.
  mesh.frustumCulled = false
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  return mesh
}

/** Points a model's -Z along `direction`. */
function aimMatrix(out: THREE.Matrix4, at: THREE.Vector3, direction: THREE.Vector3, up: THREE.Vector3): void {
  Z.copy(direction).negate().normalize()
  X.crossVectors(up, Z)
  if (X.lengthSq() < 1e-5) X.set(1, 0, 0)
  X.normalize()
  Y.crossVectors(Z, X)
  out.makeBasis(X, Y, Z).setPosition(at)
}
