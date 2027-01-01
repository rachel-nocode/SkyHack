import * as THREE from 'three'
import { CHARGE_LOW, throb, type Delivery } from '../sim/delivery'
import { lerp, smoothstep } from '../sim/math'
import { darkness } from './atmosphere'
import { heartCard, heartMaterial } from './heart-light'
import { createPaintMaterial } from './materials'
import { heartOutline, Modeler } from './modeling'
import type { RoadSpot } from './ribbon'
import type { RoadGlow } from './road-glow'

/** Gold while there is time, red when there is not. The same two colours as the heart on screen. */
const FULL = new THREE.Color('#ffa836')
const FLAT = new THREE.Color('#ff2c1c')
/** Halfway between the two, the battery is this full. */
const FADES = [CHARGE_LOW - 0.04, CHARGE_LOW + 0.34] as const

/** Half as wide and as high as the box is, and how long. Metres. */
const [WIDE, HIGH, LONG] = [0.148, 0.108, 0.37]
export const BOX_WIDTH = WIDE * 2
/** Metres from side to side of the heart in the window, and how much brighter it burns than its colour. */
const HEART = 0.134
const BURNS = 1.75
/** The tail of the bike climbs, and the box leans back with it. In the space of the box, its floor is at 0 and +Z is the back. */
const ON_THE_TAIL = new THREE.Matrix4().makeRotationX(-0.13).setPosition(0, 0.97, 0.55)
/** The middle of the heart, in the space of the bike. */
export const HEART_AT = new THREE.Vector3(0, HIGH * 0.92, LONG + 0.012).applyMatrix4(ON_THE_TAIL)

const [SHELL, STRAP, RUBBER, STEEL, LIGHT] = [0, 1, 2, 3, 4]
const COLORS = ['#f4efe6', '#ff4d2e', '#15181d', '#b4bac0', '#ffa836']

/** A soft box standing on the floor, from one end to the other. `grow` makes it that much bigger all round, and `below` lets it reach through the floor. */
function crate(m: Modeler, from: number, to: number, grow: number, bevel: number, below = 0): void {
  const slice = (z: number, less: number) => ({ z, y: HIGH - below / 2, halfWidth: WIDE + grow - less, halfHeight: HIGH + below / 2 + grow - less, square: 8 })
  m.loft([slice(from, bevel), slice(from + bevel * 0.3, bevel * 0.3), slice(from + bevel, 0), slice(to - bevel, 0), slice(to - bevel * 0.3, bevel * 0.3), slice(to, bevel)], 40)
}

/** The line of light where the lid meets the box: once around, with round corners. */
function seam(): THREE.Vector3[] {
  const [x, z, round] = [WIDE + 0.001, LONG / 2 + 0.001, 0.02]
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
  const path = corners.flatMap(([across, along], i) => [0, 0.5, 1].map((t) => {
    const angle = (i + t) * (Math.PI / 2)
    return new THREE.Vector3(across * (x - round) + Math.cos(angle) * round, HIGH * 1.52, LONG / 2 + along * (z - round) + Math.sin(angle) * round)
  }))
  return [...path, path[0]]
}

function buildBox(): THREE.BufferGeometry {
  const m = new Modeler()
  m.at(ON_THE_TAIL, () => {
    m.paint(RUBBER, 0.6).mirror(() => {
      m.rod([0.092, -0.012, 0.02], [0.092, -0.012, LONG - 0.02], 0.012, 8)
      for (const z of [0.07, LONG - 0.07]) m.rod([0.092, -0.012, z], [0.07, -0.045, z], 0.01, 6)
    })
    m.paint(SHELL, 0.24)
    crate(m, 0, LONG, 0, 0.022)
    m.paint(RUBBER, 0.55)
    for (const z of [0.012, LONG - 0.05]) crate(m, z, z + 0.038, 0.006, 0.006)
    m.paint(STRAP, 0.72)
    for (const z of [0.1, 0.244]) crate(m, z, z + 0.026, 0.004, 0.002, 0.03)
    m.paint(STEEL, 0.32, 1)
    for (const z of [0.113, 0.257]) m.move(0.075, HIGH * 2 + 0.006, z, () => m.box(0.04, 0.008, 0.036))
    // A handle across the lid.
    m.paint(RUBBER, 0.5).tube([[-0.052, 0], [-0.046, 0.022], [-0.03, 0.03], [0.03, 0.03], [0.046, 0.022], [0.052, 0]].map(([x, y]) => new THREE.Vector3(x, HIGH * 2 + y, LONG / 2)), 0.008, 8)
    m.paint(LIGHT, 0.4, 0, 5).tube(seam(), 0.0042, 6, false)
    m.mirror(() => m.move(WIDE + 0.001, HIGH * 0.74, LONG / 2, () => m.plate(heartOutline(0.078), 0.004)))
    // The window at the back: dark glass in a steel ring.
    const pane = (z: number, grow: number) => ({ z, y: HIGH * 0.92, halfWidth: 0.098 + grow, halfHeight: 0.084 + grow, square: 3.4 })
    m.paint(STEEL, 0.25, 1).loft([pane(LONG - 0.001, 0.007), pane(LONG + 0.004, 0.005)], 32)
    m.paint(RUBBER, 0.06).loft([pane(LONG, 0), pane(LONG + 0.0055, -0.001)], 32)
  })
  return m.build()
}

type Beating = Pick<Delivery, 'charge' | 'pulse'>

/** What everybody is after: a box with a heart in it, strapped to the tail of the bike. It beats and glows for as long as the battery lasts. */
export class HeartBox {
  readonly group = new THREE.Group()
  private readonly paint = createPaintMaterial(COLORS, { grime: 0.35, motion: 0, fill: 0.34, glossy: true })
  /** The heart's own time. It goes on while the rest of the world stands still. */
  private readonly clock = { value: 0 }
  private readonly heart = new THREE.Mesh(heartCard(HEART), heartMaterial(HEART, this.clock))
  private readonly tone = new THREE.Color()
  /** From 1 to 0, right after something went into it. */
  private fed = 0

  constructor() {
    const box = new THREE.Mesh(buildBox(), this.paint)
    box.castShadow = true
    box.receiveShadow = true
    this.heart.applyMatrix4(new THREE.Matrix4().makeTranslation(0, HIGH * 0.92, LONG + 0.012).premultiply(ON_THE_TAIL))
    this.heart.renderOrder = 8
    this.group.add(box, this.heart)
  }

  /** `spot` is where the bike is, for the light that falls on the road behind it. */
  update(heart: Beating, spot: RoadSpot, glow: RoadGlow, dt: number): void {
    const power = this.beat(heart, dt)
    if (spot.h < 1.5) glow.light('soft', spot.s - 0.9, spot.x, 2.8, 3.8, this.tone, (0.05 + darkness(0.8) * 0.3) * power)
  }

  /** Something goes into the battery. The heart jumps. */
  feed(): void {
    this.fed = 1
  }

  /** Only the heart itself. Returns how bright it is. */
  beat({ charge, pulse }: Beating, dt: number): number {
    this.clock.value += dt
    this.fed = Math.max(0, this.fed - dt * 3.5)
    const alive = charge > 0
    const beat = alive ? Math.max(throb(pulse), this.fed * 1.6) : 0
    const power = alive ? lerp(0.55, 1.35, beat) : 0.03
    const { tone, paint: { paint }, heart: { material: { uniforms } } } = this
    tone.lerpColors(FLAT, FULL, smoothstep(...FADES, charge))
    paint.uSlots.value[LIGHT].copy(tone)
    paint.uShine.value = power
    uniforms.uTone.value.copy(tone).multiplyScalar(alive ? BURNS : 0.04)
    uniforms.uSqueeze.value = beat
    return power
  }

  dispose(): void {
    this.paint.dispose()
    this.heart.material.dispose()
    for (const thing of this.group.children) if (thing instanceof THREE.Mesh) thing.geometry.dispose()
  }
}
