import * as THREE from 'three'
import { TAU } from '../../sim/math'
import type { Modeler } from '../modeling'
import { MILL } from './paint'
import type { Tone } from './scenery'
import type { Site } from './site'

/** Far below the smoke, where nobody sees that nothing touches the ground. */
export const FOOT = -95

export const FIRELIGHT: Tone = [1, 0.36, 0.08]
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
type Point = readonly [x: number, y: number, z: number]
/** Radius and height, listed from the bottom up. */
type Profile = Array<[radius: number, height: number]>

/**
 * The parts that a steel mill is made of. Each one stands in the middle of the space it is drawn in, with
 * the height of the road at 0, and brings its own smoke, fire and glow.
 */
export class Mill {
  private readonly site: Site
  private readonly m: Modeler

  constructor(site: Site, m: Modeler) {
    this.site = site
    this.m = m
  }

  /** A round body standing upright. */
  round(profile: Profile, sides = 20): this {
    this.m.place([0, 0, 0], [0, 0, Math.PI / 2], () => this.m.spin(profile, sides))
    return this
  }

  /** A hoop around a round body. */
  hoop(radius: number, height: number, out = 0.4, tall = 0.6, sides = 20): this {
    return this.round([[radius, height - tall / 2], [radius + out, height - tall / 2], [radius + out, height + tall / 2], [radius, height + tall / 2]], sides)
  }

  /** A steel girder with flanges, from one point to another. */
  beam(from: Point, to: Point, wide = 0.7, tall = wide * 1.4): this {
    const { m } = this
    const a = v(...from)
    const along = v(...to).sub(a)
    const long = along.length()
    const turn = new THREE.Matrix4().lookAt(v(0, 0, 0), along, Math.abs(along.y) > long * 0.95 ? v(0, 0, 1) : v(0, 1, 0))
    m.at(turn.setPosition(a.addScaledVector(along, 0.5)), () => {
      m.box(wide * 0.3, tall, long)
      for (const side of [-1, 1]) m.move(0, (side * tall) / 2, 0, () => m.box(wide, tall * 0.16, long))
    })
    return this
  }

  /** A ring of small lamps, like the ones on every walkway of a mill. */
  lamps(radius: number, height: number, count: number, slot: number = MILL.lamp, size = 0.4): this {
    const { m } = this
    m.paint(slot, 0.4, 0, 6)
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * TAU
      m.move(Math.cos(angle) * radius, height, Math.sin(angle) * radius, () => m.box(size, size, size))
    }
    return this
  }

  /** A walkway around a round body. */
  walkway(radius: number, height: number, out = 2.4): this {
    const { m } = this
    m.paint(MILL.iron, 0.7, 0.4)
    this.hoop(radius, height, out, 0.35, 16)
    m.paint(MILL.hazard, 0.6, 0.2)
    this.hoop(radius + out - 0.1, height + 1.1, 0.16, 0.16, 16)
    return this.lamps(radius + out + 0.15, height + 0.5, 8)
  }

  chimney(top: number, radius: number, burns: 'smoke' | 'fire', slot: number = MILL.soot): this {
    const { m, site } = this
    m.paint(slot, 0.9, 0)
    this.round([[radius * 1.8, FOOT], [radius * 1.45, top * 0.2 + FOOT * 0.3], [radius, top], [radius * 0.72, top]], 16)
    // Two bands of warning paint, then a red lamp on every side.
    m.paint(MILL.oxide, 0.7, 0)
    for (const down of [2.2, 8.4]) this.hoop(radius * (1 + down * 0.004), top - down, 0.12, 2.8, 16)
    this.walkway(radius * 1.04, top - 12.5, 1.6)
    this.lamps(radius + 0.35, top - 0.4, 4, MILL.warning, 0.6)
    const mouth = m.spot(0, top - 0.5, 0)
    if (burns === 'smoke') site.smoke.rise(mouth, { width: radius * 2.2, height: 80 + top * 0.5, spread: 5, drift: 55, power: 0.85 })
    else this.flare(mouth, radius * 2.4, radius * 11)
    return this
  }

  /** Fire out of a pipe, with its light in the smoke around it. */
  flare(at: THREE.Vector3, width: number, height: number): this {
    const { fire, halos } = this.site
    fire.rise(at, { width, height, spread: 1.5, drift: height * 0.22 })
    halos.shine(at.clone().add(v(0, height * 0.35, 0)), height * 1.7, [0.62, 0.2, 0.045], 1)
    return this
  }

  coolingTower(top: number, radius: number): this {
    const { m, site } = this
    const waist = top * 0.62
    const profile = Array.from({ length: 13 }, (_, i): [number, number] => {
      const y = FOOT + ((top - FOOT) * i) / 12
      return [radius * Math.sqrt(1 + ((y - waist) / 70) ** 2), y]
    })
    m.paint(MILL.soot, 0.95, 0)
    this.round(profile, 40)
    this.hoop(profile[12][0] - 0.6, top, 1.1, 1.8, 40)
    this.lamps(profile[12][0] + 0.7, top + 0.4, 10, MILL.warning, 0.7)
    site.smoke.rise(m.spot(0, top - 3, 0), { width: radius * 1.9, height: 130, spread: 2.6, drift: 70, power: 0.8 })
    return this
  }

  /** A round gas tank on legs. */
  tank(radius: number, middle: number): this {
    const { m } = this
    m.paint(MILL.soot, 0.55, 0.35).move(0, middle, 0, () => m.ball(radius, 12, 24))
    m.paint(MILL.iron, 0.7, 0.4)
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * TAU
      m.rod([Math.cos(angle) * radius, FOOT, Math.sin(angle) * radius], [Math.cos(angle) * radius, middle, Math.sin(angle) * radius], 0.45, 6)
    }
    m.at(new THREE.Matrix4().makeTranslation(0, middle, 0), () => this.walkway(radius - 0.1, 0, 1.6))
    return this
  }

  /** Rows of tall bins with a lit gallery running over the top of them. */
  silos(rows: number, top: number, radius = 5): this {
    const { m } = this
    for (let row = 0; row < rows; row += 1) {
      for (const side of [-1, 1]) {
        m.move(side * radius * 1.04, 0, (row - (rows - 1) / 2) * radius * 2.08, () => {
          m.paint(MILL.soot, 0.8, 0.1)
          this.round([[radius, FOOT], [radius, top], [radius * 0.4, top + radius * 0.5], [0.01, top + radius * 0.5]], 18)
          m.paint(MILL.iron, 0.7, 0.4)
          for (let y = top - 1; y > top - 40; y -= 8) this.hoop(radius, y, 0.3, 0.5, 18)
        })
      }
    }
    const half = rows * radius * 1.1
    return this.gallery([0, top + radius * 0.5 + 1.6, -half], [0, top + radius * 0.5 + 1.6, half])
  }

  /** A closed bridge for a conveyor belt, with a row of lit windows on both sides. */
  gallery(from: Point, to: Point, legs = 0): this {
    const { m } = this
    const a = v(...from)
    const along = v(...to).sub(a)
    const long = along.length()
    m.at(new THREE.Matrix4().lookAt(v(0, 0, 0), along, v(0, 1, 0)).setPosition(a.clone().addScaledVector(along, 0.5)), () => {
      m.paint(MILL.rust, 0.8, 0.2).box(3.6, 3.4, long)
      m.paint(MILL.iron, 0.7, 0.4).move(0, 1.85, 0, () => m.box(4.2, 0.35, long + 0.6))
      m.paint(MILL.lamp, 0.4, 0, 2.6)
      const panes = Math.floor(long / 4)
      for (let i = 0; i < panes; i += 1) {
        for (const side of [-1, 1]) m.move(side * 1.82, 0.35, (i + 0.5 - panes / 2) * 4, () => m.box(0.06, 0.85, 2.2))
      }
    })
    m.paint(MILL.iron, 0.7, 0.4)
    for (let i = 0; i < legs; i += 1) {
      const top = a.clone().addScaledVector(along, (i + 0.5) / legs)
      const out = v(along.z, 0, -along.x).normalize().multiplyScalar(5)
      for (const side of [-1, 1]) this.beam([top.x + out.x * side, FOOT, top.z + out.z * side], [top.x, top.y - 1.6, top.z], 0.8)
    }
    return this
  }

  /** The heart of the mill: a furnace as tall as a tower block inside a steel frame, with its pipes on top. */
  furnace(): this {
    const { m, site } = this
    m.paint(MILL.oxide, 0.75, 0.25)
    this.round([[11, FOOT], [11, -16], [12.6, -11], [12.6, -3], [10.2, 20], [7.6, 38], [7.6, 43], [4.4, 47], [4.4, 53], [2, 55]], 28)
    m.paint(MILL.iron, 0.6, 0.5)
    for (const [radius, y] of [[12.6, -7], [11.7, 5], [10.9, 13], [10, 21], [9, 29], [7.8, 37]]) this.hoop(radius, y, 0.55, 1, 28)
    // Blast pipes in a ring, each with a white-hot peephole.
    m.paint(MILL.rust, 0.6, 0.4)
    this.hoop(14.4, -4.6, 1.9, 1.9, 28)
    m.paint(MILL.hot, 0.4, 0, 9)
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * TAU
      m.move(Math.cos(angle) * 12.9, -8.4, Math.sin(angle) * 12.9, () => m.box(1, 1.3, 1))
    }
    this.frame(15.5, [-14, 4, 21, 37, 49])
    for (const [radius, y] of [[12.4, 4.6], [10, 21.6], [7.7, 37.6]]) this.walkway(radius, y, 5.4)
    // Four pipes carry the gas off the top, join, and dive down to the dust catcher.
    m.paint(MILL.rust, 0.6, 0.35)
    m.mirror(() => {
      for (const z of [-3.4, 3.4]) m.tube([v(3, 46, z), v(3.4, 58, z * 0.9), v(2, 66, z * 0.5), v(0, 70, 0)], 1.15, 10)
    })
    m.tube([v(0, 69, 0), v(5, 70.5, 0), v(12, 66, 0), v(34, 32, 0), v(37, 26, 0), v(37.5, 20, 0)], 2.3, 14)
    m.move(37.5, 0, 0, () => {
      this.round([[1.4, -14], [7.4, -4], [7.4, 14], [2.4, 21]], 22)
      this.walkway(7.4, 13, 1.8)
      this.frame(8.4, [-6, 10])
    })
    // A lift on rails takes ore up to the top.
    m.paint(MILL.iron, 0.7, 0.4)
    for (const x of [-2.2, 2.2]) this.beam([x, -34, 78], [x, 51, 9], 0.9, 1.8)
    for (let i = 1; i < 14; i += 1) this.beam([-2.2, -34 + i * 6.07, 78 - i * 4.93], [2.2, -34 + i * 6.07, 78 - i * 4.93], 0.5)
    m.paint(MILL.hazard, 0.6, 0.3).place([0, 8.5, 45], [-0.62, 0, 0], () => m.box(3.4, 3, 5.4))
    this.flare(m.spot(-2.4, 73, 0), 5, 30)
    m.paint(MILL.iron, 0.6, 0.4).rod([-2.4, 66, 0], [-2.4, 73.5, 0], 0.7, 8)
    site.halos.shine(m.spot(0, -8, 0), 58, [0.75, 0.24, 0.05], 0.6)
    return this
  }

  /** A roof of steep ridges, each with a glowing window along its back. */
  sawtooth(width: number, depth: number, y: number): this {
    const { m } = this
    const teeth = Math.max(2, Math.round(depth / 9))
    const deep = depth / teeth
    for (let i = 0; i < teeth; i += 1) {
      m.move(0, y, (i + 0.5 - teeth / 2) * deep, () => {
        m.paint(MILL.iron, 0.8, 0.2).plate([[-deep / 2, 0], [deep / 2, 0], [deep / 2, deep * 0.55]], width)
        m.paint(MILL.hot, 0.4, 0, 1.6).move(0, deep * 0.28, deep / 2 + 0.05, () => m.box(width * 0.94, deep * 0.36, 0.1))
      })
    }
    return this
  }

  /** Four legs with a girder all round at every height listed. */
  frame(half: number, levels: readonly number[]): this {
    const { m } = this
    m.paint(MILL.iron, 0.7, 0.45)
    const top = levels[levels.length - 1]
    const corners: ReadonlyArray<readonly [number, number]> = [[half, half], [half, -half], [-half, -half], [-half, half]]
    corners.forEach(([x, z], i) => {
      this.beam([x, FOOT, z], [x, top, z], 1.3)
      const [nx, nz] = corners[(i + 1) % 4]
      levels.forEach((y, k) => {
        this.beam([x, y, z], [nx, y, nz], 0.9)
        if (k > 0) this.beam([x, levels[k - 1], z], [nx, y, nz], 0.55)
      })
    })
    return this
  }

  /** Tall ovens with round heads that heat the air for a furnace. */
  stoves(count: number, top = 40): this {
    const { m, site } = this
    for (let i = 0; i < count; i += 1) {
      m.move(0, 0, (i - (count - 1) / 2) * 12.5, () => {
        m.paint(MILL.rust, 0.7, 0.3)
        this.round([[4.7, FOOT], [4.7, top], [5.3, top + 1.5], [5.1, top + 4], [3.6, top + 6.8], [0.01, top + 8.2]], 20)
        m.paint(MILL.iron, 0.6, 0.45)
        for (let y = -10; y < top; y += 10) this.hoop(4.7, y, 0.35, 0.7, 20)
        this.walkway(5, top + 1, 1.7)
      })
    }
    const half = (count * 12.5) / 2
    m.paint(MILL.oxide, 0.6, 0.35).tube([v(8, 4, -half - 6), v(8, 4, half + 6)], 1.7, 12)
    m.move(-11, 0, half, () => this.chimney(top + 42, 2.7, 'smoke', MILL.oxide))
    site.halos.shine(m.spot(6, 0, 0), 34, [0.4, 0.14, 0.03], 0.4)
    return this
  }
}
