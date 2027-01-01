import * as THREE from 'three'
import type { WeaponId } from '../sim/moves'
import type { AttackKind, Rider, Side } from '../sim/rider'
import type { GlowRibbons } from './glow-ribbons'
import type { Racer } from './racer'
import { roadPoint, type RoadSpot } from './ribbon'

/** The line of light a tail lamp leaves behind, drawn along the path the bike really took. */
export class TailTrail {
  private readonly spots: RoadSpot[] = []
  private readonly head: RoadSpot = { s: 0, x: 0, h: 0 }
  private readonly points: readonly THREE.Vector3[]
  private readonly longest: number
  private readonly spacing: number

  /** `spacing` is how many metres lie between two of its points. */
  constructor(longest = 22, spacing = 1.5) {
    this.points = Array.from({ length: longest + 1 }, () => new THREE.Vector3())
    this.longest = longest
    this.spacing = spacing
  }

  follow(rider: Rider, lean: number): void {
    const { head, spots, longest, spacing } = this
    head.s = rider.s - 1
    head.x = rider.x + Math.sin(lean) * 0.88
    head.h = rider.h + Math.cos(lean) * 0.9
    const last = spots[0]
    if (last && Math.abs(head.s - last.s) > 40) this.clear()
    if (last && head.s - last.s < spacing) return
    const spot = spots.length >= longest ? spots.pop()! : { s: 0, x: 0, h: 0 }
    spots.unshift(Object.assign(spot, head))
  }

  draw(ribbons: GlowRibbons, color: THREE.Color, power: number, width: number): void {
    const { spots, points, head } = this
    if (spots.length < 2) return
    roadPoint(head.s, head.x, head.h, points[0])
    spots.forEach((spot, i) => roadPoint(spot.s, spot.x, spot.h, points[i + 1]))
    ribbons.strand(points.slice(0, spots.length + 1), color, (t) => width * (1 - t * 0.6), (t) => power * (1 - t) ** 1.6)
  }

  clear(): void {
    this.spots.length = 0
  }
}

const ARC_COLORS: Record<WeaponId | 'kick', THREE.Color> = {
  pipe: new THREE.Color('#ffe9cf'), hammer: new THREE.Color('#ffb95c'), chain: new THREE.Color('#cfe6ff'),
  blade: new THREE.Color('#ff5fa6'), kick: new THREE.Color('#ffffff'),
}
const ARC_LIFE = 0.13
/** In overdrive every swing leaves fire behind. */
const BLAZING = new THREE.Color('#ff7a1c')
const TONE = new THREE.Color()

interface ArcPoint {
  at: THREE.Vector3
  age: number
}

const inverse = new THREE.Matrix4()

/** The end of whatever somebody hits with: the weapon or a foot. `beyond` is how many metres further out, in the same direction. */
export function reachOf({ joints, weaponGrip, weaponTip }: Racer, kind: AttackKind, side: Side, beyond: number, out: THREE.Vector3): THREE.Vector3 {
  const [from, to] = kind !== 'kick' ? [weaponGrip, weaponTip] : side === 1 ? [joints.kneeR, joints.toeR] : [joints.kneeL, joints.toeL]
  return out.subVectors(to, from).normalize().multiplyScalar(beyond).add(to)
}

/** The sweep left in the air by a swing. Kept in the bike's own space, so speed does not smear it. */
export class SwingArc {
  private readonly points: ArcPoint[] = []
  private readonly tone: THREE.Color | null
  private readonly beyond: number
  private color = ARC_COLORS.pipe

  /** `tone` takes the place of the colour that belongs to the weapon, and `beyond` is how many metres past its end the light runs. */
  constructor(tone: THREE.Color | null = null, beyond = 0) {
    this.tone = tone
    this.beyond = beyond
  }

  follow(racer: Racer, rider: Rider, dt: number): void {
    for (const point of this.points) point.age += dt
    while (this.points.length > 0 && this.points[0].age > ARC_LIFE) this.points.shift()
    const { attack } = rider
    if (!attack || racer.crashed || attack.kind === 'ram') return
    const { windup, active } = attack.move
    if (attack.time < windup * 0.8 || attack.time > windup + active + 0.04) return
    const kick = attack.kind === 'kick'
    this.color = this.tone ?? ARC_COLORS[kick ? 'kick' : rider.weapon]
    const at = reachOf(racer, attack.kind, attack.side, this.beyond, new THREE.Vector3())
    this.points.push({ at: at.applyMatrix4(inverse.copy(racer.matrix).invert()), age: 0 })
  }

  /** `blaze` is how deep the rider is in overdrive, from 0 to 1. */
  draw(ribbons: GlowRibbons, bike: THREE.Matrix4, blaze: number): void {
    const { points } = this
    if (points.length < 3) return
    const curve = new THREE.CatmullRomCurve3(points.map(({ at }) => at))
    const smooth = curve.getPoints(20)
    for (const point of smooth) point.applyMatrix4(bike)
    const fade = 1 - points[points.length - 1].age / ARC_LIFE
    ribbons.strand(smooth, TONE.lerpColors(this.color, BLAZING, blaze), (t) => 0.05 + t * (0.3 + blaze * 0.5), (t) => t * t * (1.5 + blaze * 3) * fade)
  }
}
