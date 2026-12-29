import * as THREE from 'three'
import { BODIES } from '../sim/bodies'
import { clamp01 } from '../sim/math'
import type { Rival } from '../sim/rival'
import type { Fighter } from '../sim/roster'
import { TAIL_RED, type Act, type Effects } from './act'
import type { RideContext } from './actor'
import { air, darkness } from './atmosphere'
import type { Flames } from './flames'
import { Machine } from './machine'
import type { Garage } from './racer'
import type { RoadSpot } from './ribbon'
import type { RoadGlow } from './road-glow'
import type { MachineId } from './sculptures'
import type { Sparks } from './sparks'
import type { Solid } from './view'

const HEADLIGHT = new THREE.Color('#ffe8c4')
const DANGER = new THREE.Color('#ff3018')
const BLAZE = new THREE.Color('#ff8a2a')
/** Under this share of its health, a machine starts to smoke. */
const SMOKING = 0.62
/** Metres of road beside it that light up before it swings. */
const SWEEP = 5.4
/** The wind bends the fire from its pipes this far back, in radians. */
const WINDSWEPT = new THREE.Matrix4().makeRotationX(-0.62)

const PIPE = new THREE.Matrix4()
const TURN = new THREE.Matrix4()
const MOUTH = new THREE.Vector3()

/** A car or a truck, with its lights on the road, its smoke, and the warning before it swings. */
export class MachineAct implements Act {
  readonly actor: Machine
  readonly solid: Solid
  private readonly smoke: RoadSpot = { s: 0, x: 0, h: 0 }

  constructor(fighter: Fighter, id: MachineId, garage: Garage) {
    this.actor = new Machine(fighter, id, garage)
    const { halfWidth, halfLength, height } = BODIES[id]
    this.solid = { s: -1e6, x: 0, halfWidth, halfLength, height }
  }

  update(rival: Rival, context: RideContext, { glow, flames, sparks }: Effects, dt: number): void {
    const { actor, solid } = this
    const { spot, crashed } = actor
    actor.update(rival, context, dt)
    Object.assign(solid, { s: spot.s, x: spot.x })
    this.smoulder(rival, sparks, dt)
    if (crashed) return
    this.lightRoad(rival, glow)
    this.warn(rival, glow)
    this.spitFire(flames, context.time)
    sparks.tyres(rival, dt, air.uWet.value, rival.state === 'stagger', 0)
  }

  private lightRoad({ s, x, h }: Rival, glow: RoadGlow): void {
    const { solid: { halfWidth, halfLength }, actor: { model: { head, tail }, alarm } } = this
    const near = clamp01(1 - h / 3)
    const dark = darkness(0.8)
    glow.shade(s, x, halfWidth * 2.9, halfLength * 2.35, 0.88 * near)
    glow.light('beam', s + halfLength + 9, x, 9, 19, HEADLIGHT, (dark * 0.34 + alarm * 0.5) * near)
    const shine = (0.06 + dark * (0.3 + air.uWet.value * 0.5)) * near
    for (const side of [-1, 1]) glow.light('smear', s - tail[2] - 2.4, x + side * head[0], 0.8, 5, TAIL_RED, shine)
  }

  /** Paints the road red where it is about to swing. */
  private warn({ s, x, attack }: Rival, glow: RoadGlow): void {
    const { solid: { halfWidth, halfLength }, actor: { alarm } } = this
    if (!attack || alarm < 0.02) return
    glow.light('soft', s, x + attack.side * (halfWidth + SWEEP / 2), SWEEP * 1.5, halfLength * 3, DANGER, 0.5 + alarm * 1.4)
  }

  /** Fire out of the pipes behind the cab. It leaps up before the truck swings. */
  private spitFire(flames: Flames, time: number): void {
    const { model: { stacks }, matrix, alarm } = this.actor
    stacks?.forEach(([x, h, z], i) => {
      for (const side of [-1, 1]) {
        const flicker = 0.78 + 0.22 * Math.sin(time * 37 + i * 2.1 + side)
        PIPE.copy(matrix).multiply(TURN.makeTranslation(side * x, h, z)).multiply(WINDSWEPT)
        flames.add(PIPE, MOUTH, (1.1 + alarm * 1.9) * flicker, 0.42 + alarm * 0.22, BLAZE)
      }
    })
  }

  private smoulder({ health, maxHealth, v }: Rival, sparks: Sparks, dt: number): void {
    const { actor, smoke, solid } = this
    const heat = actor.crashed ? 1 : clamp01(1 - health / maxHealth / SMOKING)
    if (heat <= 0) return
    const [x, h, z] = actor.model.hood
    Object.assign(smoke, { s: actor.spot.s - (actor.crashed ? 0 : z), x: actor.spot.x + x, h: actor.crashed ? actor.spot.h : actor.spot.h + h })
    sparks.smoulder(smoke, actor.crashed ? v * 0.5 : v, dt, heat, solid.halfWidth)
  }

  clear(): void {
    this.actor.recover()
  }

  dispose(): void {
    this.actor.dispose()
  }
}
