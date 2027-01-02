import * as THREE from 'three'
import { clamp01, smoothstep } from '../sim/math'
import { air } from './atmosphere'
import type { Dazzle } from './dazzle'
import type { GlowRibbons } from './glow-ribbons'
import type { Quality } from './quality'
import { roadPoint } from './ribbon'
import { Streaks } from './streaks'

interface Bolt {
  branches: THREE.Vector3[][]
  age: number
}

const BOLT_COLOR = new THREE.Color('#cfe0ff')

/** A jagged path made by bending a straight line over and over. */
function jag(from: THREE.Vector3, to: THREE.Vector3, passes: number, wobble: number): THREE.Vector3[] {
  let points = [from, to]
  let reach = from.distanceTo(to) * wobble
  for (let pass = 0; pass < passes; pass += 1) {
    points = points.flatMap((point, i) => {
      if (i === points.length - 1) return [point]
      const middle = point.clone().add(points[i + 1]).multiplyScalar(0.5)
      middle.x += (Math.random() - 0.5) * reach
      middle.y += (Math.random() - 0.5) * reach * 0.4
      middle.z += (Math.random() - 0.5) * reach
      return [point, middle]
    })
    reach *= 0.52
  }
  return points
}

/** Rain, lightning, and the specks that show how fast the air is going by. */
export class Weather {
  readonly group = new THREE.Group()
  /** Called when lightning strikes, with how far away it was in metres. */
  onStrike: (distance: number) => void = () => {}
  private readonly rain: Streaks
  private readonly specks: Streaks
  private readonly dazzle: Dazzle
  private bolt: Bolt | null = null
  private flash = 0
  private flicker = 0
  private untilStrike = 2

  constructor(quality: Quality, dazzle: Dazzle) {
    this.dazzle = dazzle
    this.rain = new Streaks({
      count: Math.round(2600 * quality.particles), box: [34, 18, 60], fall: [3, -22, 4], thick: 0.03, shutter: 0.025, near: 4, tone: '#dce8f2',
    })
    this.specks = new Streaks({
      count: Math.round(420 * quality.particles), box: [30, 5, 90], fall: [0.4, -0.2, 0.3], thick: 0.04, shutter: 0.018, near: 9, tone: '#fff4e4',
    })
    this.group.add(this.rain.mesh, this.specks.mesh)
  }

  update(s: number, travel: THREE.Vector3, dt: number, ribbons: GlowRibbons): void {
    const storm = air.uStorm.value
    this.rain.update(travel, smoothstep(0.35, 0.95, storm) * 1.8, dt)
    const speed = travel.length()
    this.specks.update(travel, clamp01((speed - 34) / 46) * (1 - storm * 0.7) * 0.6, dt)
    this.stepLightning(s, storm, dt)
    this.drawBolt(ribbons)
  }

  private stepLightning(s: number, storm: number, dt: number): void {
    this.untilStrike -= dt
    if (storm > 0.55 && this.untilStrike <= 0 && this.dazzle.rested) {
      this.strike(s)
      this.untilStrike = 1.8 + Math.random() * 3.6
    }
    this.flash = Math.max(0, this.flash - dt * 3.2)
    this.flicker += dt
    // Real lightning strikes the same path several times in a blink.
    const pulse = this.flash > 0 ? 0.45 + 0.55 * Math.max(0, Math.sin(this.flicker * 46)) : 0
    air.uFlash.value = this.flash * this.flash * pulse * 1.5
  }

  strike(s: number, near = false): void {
    const distance = near ? 90 : 160 + Math.random() * 240
    const side = Math.random() < 0.5 ? -1 : 1
    const foot = roadPoint(s + distance, side * (near ? 46 : 60 + Math.random() * 120), -40)
    const top = foot.clone().add(new THREE.Vector3((Math.random() - 0.5) * 90, 230, (Math.random() - 0.5) * 90))
    const trunk = jag(top, foot, 5, 0.2)
    const forks = [9, 15, 21].map((at) => {
      const start = trunk[at]
      const end = start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 80, -50 - Math.random() * 30, (Math.random() - 0.5) * 80))
      return jag(start, end, 3, 0.25)
    })
    this.bolt = { branches: [trunk, ...forks], age: 0 }
    air.uStrike.value.lerpVectors(foot, top, 0.7).sub(roadPoint(s, 0, 2)).normalize()
    this.flash = (near ? 1.25 : 1) * this.dazzle.next()
    this.flicker = 0
    this.onStrike(distance)
  }

  private drawBolt(ribbons: GlowRibbons): void {
    const { bolt } = this
    if (!bolt) return
    const power = air.uFlash.value
    if (this.flash <= 0) {
      this.bolt = null
      return
    }
    bolt.branches.forEach((points, i) => {
      const main = i === 0
      ribbons.strand(points, BOLT_COLOR, (t) => (main ? 3.4 : 1.7) * (1 - t * 0.5), (t) => power * (main ? 7 : 3.5 * (1 - t)))
    })
  }

  calm(): void {
    this.flash = 0
    this.bolt = null
    air.uFlash.value = 0
  }

  dispose(): void {
    this.rain.dispose()
    this.specks.dispose()
  }
}
