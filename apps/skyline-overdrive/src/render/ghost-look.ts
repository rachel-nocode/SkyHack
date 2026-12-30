import * as THREE from 'three'
import type { Ghost } from '../sim/ghost'
import { damp, smoothstep } from '../sim/math'
import type { Rider } from '../sim/rider'
import type { Effects } from './act'
import type { RideContext } from './actor'
import { Echo } from './echo'
import type { Racer } from './racer'
import { roadMatrix, roadPoint } from './ribbon'
import { TailTrail } from './trails'

const LIGHT = new THREE.Color('#4fc4ff')
/** Nobody goes this fast without overdrive, so from here on the ghost burns like they did. Metres a second. */
const FIRE = new THREE.Color('#ff7a1c')
const BURNING = { from: 86, to: 100 } as const
/** Metres in which it comes into view: away from the player, who starts on the same spot, and away from the lens. */
const ROOM = { player: [1.5, 4.5], lens: [4, 9] } as const
/** Metres from the player where there is nothing left to see. */
const SIGHT = 520
/** A line of light all the way back to whoever is chasing. */
const TRAIL = { points: 48, spacing: 2.5, width: 0.3 } as const

/** The best rider of the day, made of light, with a long trail that shows the way they went. */
export class GhostLook {
  readonly group: THREE.Group
  /** 0 to 1, how much of them there is to see. */
  shown = 0
  /** Nobody ever sees this one. It takes up the pose, and the light copies it. */
  private readonly racer: Racer
  private readonly echo: Echo
  private readonly trail = new TailTrail(TRAIL.points, TRAIL.spacing)

  constructor(racer: Racer) {
    this.racer = racer
    this.echo = new Echo(racer)
    this.group = this.echo.group
  }

  update(ghost: Ghost, player: Rider, context: RideContext, { glow, ribbons, trails }: Effects, eye: THREE.Vector3, dt: number): void {
    const { racer, echo, trail } = this
    const { rider, finished } = ghost
    const { s, x, h, v } = rider
    const here = !finished && rider.state === 'ride' && Math.abs(s - player.s) < SIGHT
    const room = smoothstep(...ROOM.player, Math.hypot(s - player.s, x - player.x)) * smoothstep(...ROOM.lens, roadPoint(s, x, h + 1, POINT).distanceTo(eye))
    this.shown = damp(this.shown, here ? room * trails : 0, 9, dt)
    echo.group.visible = this.shown > 0.01
    if (!echo.group.visible) {
      trail.clear()
      return
    }
    racer.update(rider, context, dt)
    trail.follow(rider, racer.lean)
    const heat = smoothstep(BURNING.from, BURNING.to, v)
    TONE.lerpColors(LIGHT, FIRE, heat)
    glow.light('soft', s, x, 3.6, 6.5, TONE, 0.5 * this.shown)
    trail.draw(ribbons, TONE, this.shown * (0.5 + heat * 0.4), TRAIL.width)
    roadMatrix(s, 0, 0, ROAD)
    echo.take(racer, ROAD)
    echo.show(ROAD, TONE.multiplyScalar(this.shown * 1.5))
  }

  /** Forgets the last ride. */
  clear(): void {
    this.shown = 0
    this.group.visible = false
    this.racer.recover()
    this.trail.clear()
  }

  dispose(): void {
    this.echo.dispose()
    this.racer.dispose()
  }
}

const ROAD = new THREE.Matrix4()
const TONE = new THREE.Color()
const POINT = new THREE.Vector3()
