import * as THREE from 'three'
import type { GlowRibbons } from './glow-ribbons'

const BENDS = 13
/** Seconds that it keeps one shape. */
const HOLDS = 0.045
/** It strays this share of its own length from a straight line, and never further than this many metres. */
const STRAYS = { share: 0.055, most: 0.6 } as const

/** A crooked line of light between two points, that keeps jumping into a new shape. */
export class Lightning {
  private readonly points = Array.from({ length: BENDS }, () => new THREE.Vector3())
  private readonly bends = Array.from({ length: BENDS }, () => new THREE.Vector3())
  private held = Infinity

  /** `wild` makes it stray that many times as far. */
  draw(ribbons: GlowRibbons, from: THREE.Vector3, to: THREE.Vector3, wild: number, tone: THREE.Color, width: number, power: number, dt: number): void {
    const strays = Math.min(STRAYS.most, from.distanceTo(to) * STRAYS.share) * wild
    this.held += dt
    if (this.held > HOLDS) {
      this.held = 0
      for (const bend of this.bends) bend.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
    }
    this.points.forEach((point, i) => {
      const t = i / (BENDS - 1)
      // Tied down at both ends.
      point.lerpVectors(from, to, t).addScaledVector(this.bends[i], strays * 2 * Math.min(1, t * 4, (1 - t) * 4))
    })
    ribbons.strand(this.points, tone, () => width, () => power)
  }
}
