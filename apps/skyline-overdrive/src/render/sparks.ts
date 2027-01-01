import * as THREE from 'three'
import { clamp01, lerp } from '../sim/math'
import type { Rider, Side } from '../sim/rider'
import { ROAD_HALF_WIDTH } from '../sim/track'
import type { Dazzle } from './dazzle'
import type { Particle, Particles } from './particles'
import type { RoadSpot } from './ribbon'

const HOT = new THREE.Color('#ffc070')
const COLD = new THREE.Color('#9fd4ff')
const FIRE = new THREE.Color('#ff8a30')
const DANGER = new THREE.Color('#ff3524')
const WHITE = new THREE.Color('#ffffff')
const JET = new THREE.Color('#66bcff')
const DUST = new THREE.Color('#e8ddd0')
const SMOKE = new THREE.Color('#5a5350')
const MIST = new THREE.Color('#dfe9f2')
const SOOT = new THREE.Color('#2b2725')

/** A random number between -1 and 1. */
const jitter = () => Math.random() * 2 - 1
const between = (from: number, to: number) => from + Math.random() * (to - from)

/** Recipes: which particles each moment throws, and how they fly. */
export class Sparks {
  private readonly particles: Particles
  private readonly amount: number
  private readonly dazzle: Dazzle
  /** Leftover fractions of particles, so slow drips still add up. */
  private owed = 0

  constructor(particles: Particles, amount: number, dazzle: Dazzle) {
    this.particles = particles
    this.amount = amount
    this.dazzle = dazzle
  }

  private repeat(count: number, make: (i: number) => Particle): void {
    const total = Math.ceil(count * this.amount)
    for (let i = 0; i < total; i += 1) this.particles.spawn(make(i))
  }

  private flare(spot: RoadSpot, v: number, size: number, color: THREE.Color, power: number, life = 0.12): void {
    this.particles.spawn({ kind: 'star', ...spot, vs: v, life, size, grow: size * 2, color, power })
    this.particles.spawn({ kind: 'glow', ...spot, vs: v, life: life * 1.6, size: size * 2.2, color, power: power * 0.35 })
  }

  /** Metal on metal. */
  clash(spot: RoadSpot, v: number, side: Side, count: number, cold: boolean): void {
    const color = cold ? COLD : HOT
    this.flare(spot, v, count > 24 ? 1.5 : 1, color, 5 * this.dazzle.glint(spot.s))
    this.repeat(count, () => ({
      kind: 'spark', ...spot, vs: v + jitter() * 11 - 3, vx: side * between(1, 13) + jitter() * 4, vh: between(-1, 8),
      life: between(0.22, 0.6), size: between(0.012, 0.03), gravity: 19, drag: 1.4, bounce: 0.45, color, power: between(5, 13), streak: 0.035,
    }))
  }

  burst(spot: RoadSpot, v: number, count: number): void {
    this.flare(spot, v * 0.9, 1.6, HOT, 4 * this.dazzle.glint(spot.s), 0.13)
    this.repeat(count, () => ({
      kind: 'spark', ...spot, vs: v * between(0.6, 1.02) + jitter() * 6, vx: jitter() * 11, vh: between(0, 10),
      life: between(0.3, 0.95), size: between(0.012, 0.034), gravity: 19, drag: 1.1, bounce: 0.5, color: HOT, power: between(5, 14), streak: 0.035,
    }))
    this.repeat(count * 0.12, () => this.smoke(spot, v * 0.75, between(0.5, 1), 0.34))
  }

  /** Flakes of paint in the colours of whoever got hit. */
  chips(spot: RoadSpot, v: number, side: Side, color: THREE.Color, count: number): void {
    this.repeat(count, () => ({
      kind: 'chip', ...spot, vs: v + jitter() * 5 - 2, vx: side * between(0, 6) + jitter() * 2, vh: between(1, 6),
      life: between(0.4, 0.9), size: between(0.03, 0.075), gravity: 12, drag: 1.6, bounce: 0.2, color, cover: 1,
    }))
  }

  /** A glint on a weapon about to swing. */
  warn(spot: RoadSpot, v: number): void {
    this.flare(spot, v, 0.62, DANGER, 6, 0.32)
  }

  scrape(spot: RoadSpot, v: number, side: Side, count: number): void {
    this.repeat(count, () => ({
      kind: 'spark', ...spot, h: spot.h + jitter() * 0.25, vs: v * between(0.55, 0.95), vx: -side * between(0.5, 7), vh: between(-1, 5.5),
      life: between(0.2, 0.6), size: between(0.011, 0.028), gravity: 17, drag: 1, bounce: 0.5, color: HOT, power: between(5, 12), streak: 0.035,
    }))
  }

  /** A sliding bike throwing a rooster tail. */
  skid(spot: RoadSpot, slide: number): void {
    this.repeat(3, () => ({
      kind: 'spark', ...spot, vs: slide * between(0.4, 0.9), vx: jitter() * 5, vh: between(1, 6.5),
      life: between(0.2, 0.55), size: between(0.012, 0.03), gravity: 17, drag: 1, bounce: 0.5, color: HOT, power: between(5, 12), streak: 0.035,
    }))
    if (Math.random() < 0.25) this.particles.spawn(this.smoke(spot, slide * 0.5, 0.5, 0.3))
  }

  private smoke(spot: RoadSpot, v: number, size: number, cover: number, color = SMOKE): Particle {
    return {
      kind: 'puff', ...spot, vs: v * between(0.8, 1.05), vx: jitter() * 1.6, vh: between(0.4, 1.8), life: between(0.6, 1.3),
      size, grow: between(1.6, 3), drag: 1.8, color, cover,
    }
  }

  dust(spot: RoadSpot, v: number, size: number): void {
    this.repeat(4, () => this.smoke(spot, v, size * between(0.6, 1.2), 0.32, DUST))
  }

  touchDown(rider: Rider, force: number): void {
    const strength = clamp01(force / 13)
    const spot = { s: rider.s, x: rider.x, h: 0.12 }
    this.repeat(5 + strength * 7, () => ({
      ...this.smoke(spot, rider.v * 0.82, between(0.4, 0.8), 0.3 * strength, DUST), vx: jitter() * 5, vh: between(0.2, 1),
    }))
    if (force < 6) return
    this.repeat(16 * strength, () => ({
      kind: 'spark', ...spot, vs: rider.v * between(0.55, 0.95), vx: jitter() * 7, vh: between(0.5, 5),
      life: between(0.2, 0.5), size: between(0.012, 0.028), gravity: 17, drag: 1, bounce: 0.5, color: HOT, power: between(5, 12), streak: 0.035,
    }))
  }

  /** The jets lighting up. `burning` is for overdrive, when they burn orange. */
  kickOff(rider: Rider, burning: boolean): void {
    const spot = { s: rider.s - 1.05, x: rider.x, h: rider.h + 0.76 }
    const color = burning ? FIRE : JET
    this.flare(spot, rider.v, 1.1, color, 3.5 * this.dazzle.glint(), 0.14)
    this.repeat(18, () => ({
      kind: 'spark', ...spot, vs: rider.v - between(4, 22), vx: jitter() * 4, vh: jitter() * 3,
      life: between(0.15, 0.4), size: between(0.014, 0.03), gravity: 4, drag: 2, color, power: between(4, 10), streak: 0.04,
    }))
  }

  collect(spot: RoadSpot, v: number, color: THREE.Color): void {
    this.ring(spot, v, color, 2.6)
    this.repeat(20, (i) => {
      const angle = (i / 20) * Math.PI * 2
      return {
        kind: 'spark', ...spot, vs: v + Math.cos(angle) * 3, vx: Math.cos(angle) * 7, vh: Math.sin(angle) * 7,
        life: between(0.25, 0.5), size: 0.03, drag: 4, color, power: 6, streak: 0.04,
      }
    })
  }

  shockwave(spot: RoadSpot, v: number, color: THREE.Color, size: number): void {
    this.ring(spot, v, color, size, this.dazzle.glint(spot.s))
  }

  private ring(spot: RoadSpot, v: number, color: THREE.Color, size: number, light = 1): void {
    this.particles.spawn({ kind: 'ring', ...spot, vs: v, life: 0.34, size: size * 0.25, grow: size * 3.4, color, power: 2.6 * light })
  }

  /** Overdrive starting: a wall of sparks that runs outwards over the road. */
  ignite(rider: Rider): void {
    const spot = { s: rider.s, x: rider.x, h: rider.h + 0.8 }
    this.flare(spot, rider.v, 1.9, FIRE, 6 * this.dazzle.glint(), 0.07)
    this.repeat(90, (i) => {
      const angle = (i / 90) * Math.PI * 2
      const speed = between(16, 34)
      return {
        kind: 'spark', ...spot, h: between(0.05, 0.7), vs: rider.v + Math.cos(angle) * speed, vx: Math.sin(angle) * speed, vh: between(0.5, 6),
        life: between(0.3, 0.8), size: between(0.016, 0.04), gravity: 14, drag: 1.4, bounce: 0.5, color: HOT, power: between(6, 15), streak: 0.03,
      }
    })
  }

  /** Glowing flakes that come off somebody on fire and float away. `heat` runs from 0 to 1. */
  embers({ s, x, h, v }: Rider, dt: number, heat: number): void {
    if (Math.random() > heat * 62 * dt * this.amount) return
    this.particles.spawn({
      kind: 'spark', s: s - between(0, 1.1), x: x + jitter() * 0.4, h: h + between(0.15, 1.5), vs: v * between(0.8, 0.96), vx: jitter() * 2.4, vh: between(0.3, 3),
      life: between(0.3, 0.8), size: between(0.012, 0.028), gravity: -2, drag: 0.6, color: FIRE, power: between(4, 12), streak: 0.022,
    })
  }

  /** What drips from a burning fuse at the back of the bike. */
  sizzle({ s, x, h, v }: Rider, dt: number): void {
    if (Math.random() > 85 * dt * this.amount) return
    this.particles.spawn({
      kind: 'spark', s: s - 1.08, x: x + jitter() * 0.1, h: h + 0.8 + jitter() * 0.05, vs: v * between(0.72, 0.95), vx: jitter() * 2.6, vh: between(-0.5, 2.6),
      life: between(0.18, 0.5), size: between(0.011, 0.024), gravity: 13, drag: 0.8, bounce: 0.4, color: HOT, power: between(5, 13), streak: 0.024,
    })
  }

  /** `size` is 1 for a mine, and more when something bigger goes up. */
  explode(spot: RoadSpot, v: number, size: number): void {
    const light = this.dazzle.next(spot.s)
    const middle = { ...spot, h: spot.h + 0.8 }
    // It glows until the fire is at its biggest. Going dark in between would make two flashes out of one.
    this.flare(middle, v, 5 * size, FIRE, 9 * light, 0.28)
    this.ring(middle, v, FIRE, 8 * size, light)
    // Every puff starts as fire and ends as smoke.
    this.repeat(24, () => ({
      ...this.smoke(middle, v, between(0.8, 1.9) * size, 0.8, FIRE), vx: jitter() * 6 * size, vh: between(1, 7), life: between(0.45, 1.6), power: lerp(2, 4.5, light),
    }))
    this.repeat(60, () => ({
      kind: 'spark', ...middle, vs: v + jitter() * 18, vx: jitter() * 15, vh: between(1, 15),
      life: between(0.35, 1.1), size: between(0.016, 0.045), gravity: 19, drag: 1, bounce: 0.45, color: HOT, power: between(6, 16), streak: 0.035,
    }))
  }

  /** Something very heavy landing right across the road. */
  slam(s: number): void {
    this.repeat(46, () => ({
      ...this.smoke({ s, x: jitter() * ROAD_HALF_WIDTH, h: 0.2 }, 0, between(0.7, 1.5), 0.42, DUST), vs: jitter() * 12, vx: jitter() * 3, vh: between(0.4, 3), life: between(0.8, 2),
    }))
    this.repeat(60, () => ({
      kind: 'spark', s, x: jitter() * ROAD_HALF_WIDTH, h: 0.1, vs: jitter() * 14, vx: jitter() * 5, vh: between(1, 9),
      life: between(0.3, 0.8), size: between(0.014, 0.034), gravity: 19, drag: 1.1, bounce: 0.45, color: HOT, power: between(5, 13), streak: 0.035,
    }))
  }

  /** Smoke from something that will not last much longer. `heat` runs from 0 to 1, and past half there is fire in it. */
  smoulder(spot: RoadSpot, v: number, dt: number, heat: number, width: number): void {
    if (Math.random() > heat * 46 * dt * this.amount) return
    const fire = heat > 0.5 && Math.random() < heat * 0.6
    this.particles.spawn({
      ...this.smoke({ ...spot, x: spot.x + jitter() * width * 0.6 }, v, between(0.4, 0.9) + heat * 0.5, 0.3 + heat * 0.35, fire ? FIRE : SOOT),
      vh: between(1, 3), life: between(0.6, 1.4), ...(fire && { power: 4 }),
    })
  }

  /** Spray, dust and smoke from the back wheel, all the time. */
  tyres(rider: Rider, dt: number, wet: number, braking: boolean, boost: number): void {
    if (rider.airborne || rider.v < 12) return
    const spray = wet > 0.3 ? wet * 34 : 0
    this.owed += (spray + (braking ? 26 : 0) + boost * 14) * dt * this.amount
    while (this.owed >= 1) {
      this.owed -= 1
      const spot = { s: rider.s - 0.85, x: rider.x + jitter() * 0.1, h: 0.1 }
      this.particles.spawn({
        ...this.smoke(spot, rider.v * 0.72, between(0.18, 0.4), wet > 0.3 ? 0.2 * wet : 0.17, wet > 0.3 ? MIST : DUST),
        vh: between(0.6, 2.2), life: between(0.3, 0.7),
      })
      if (wet < 0.5) continue
      this.particles.spawn({
        kind: 'spark', ...spot, vs: rider.v * between(0.55, 0.8), vx: jitter() * 1.6, vh: between(1.5, 4.5),
        life: between(0.2, 0.4), size: 0.012, gravity: 14, color: MIST, power: 0.45, streak: 0.03,
      })
    }
  }

  /** One firework shell going off. */
  firework(spot: RoadSpot, color: THREE.Color): void {
    this.flare(spot, 0, 9, color, 6, 0.22)
    this.repeat(70, () => {
      const up = jitter()
      const angle = Math.random() * Math.PI * 2
      const flat = Math.sqrt(1 - up * up)
      const speed = between(22, 27)
      return {
        kind: 'spark', ...spot, vs: Math.cos(angle) * flat * speed, vx: Math.sin(angle) * flat * speed, vh: up * speed,
        life: between(1.1, 1.9), size: 0.13, gravity: 5, drag: 1.5, color: Math.random() < 0.2 ? WHITE : color, power: 6, streak: 0.09,
      }
    })
  }
}
