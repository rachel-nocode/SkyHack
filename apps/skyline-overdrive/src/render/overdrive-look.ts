import * as THREE from 'three'
import { damp } from '../sim/math'
import { OVERDRIVE_BLAST, OVERDRIVE_SECONDS, type Overdrive } from '../sim/overdrive'
import type { Rider } from '../sim/rider'
import { air, SKY_AWAY } from './atmosphere'
import { Echo } from './echo'
import type { Racer } from './racer'
import { roadMatrix } from './ribbon'
import type { RoadGlow } from './road-glow'
import type { Sparks } from './sparks'

const FIRE = new THREE.Color('#ff5210')
const STEEL = new THREE.Color('#8fcaff')

/** The cold runs out over the road slowly enough to see, and then over the whole city. Metres after so many seconds. */
const spread = (t: number): number => t * (90 + t * (500 + t * 2600))
/** At the end the colours rush back in from this far away, in this many seconds. */
const RETURN = { from: 1500, seconds: 0.5 } as const
/** It lasts this many beats of the music. */
const BEATS = 16

/** In the last bar the sky gets its colours back on every beat, so nobody is surprised when it ends. Metres. */
function horizon(meter: number): number {
  const beats = meter * BEATS
  return beats > 4 ? Infinity : SKY_AWAY * (1.25 - 0.45 * (beats % 1) ** 2)
}
/** The shock wave that runs over the road when it starts, in seconds and in metres a second. */
const SHOCK = { seconds: 0.5, speed: 44 } as const
/** How hard the player glows with a fire that was put out half way. */
const EMBERS = 0.15
/** Seconds between two after-images, how fast they fall behind in metres a second, and how bright they are. */
const TRAIL = { every: 0.055, drift: 5.5, power: 0.85 } as const

/** What overdrive does to the picture: the world turns to cold steel, and the player burns. */
export class OverdriveLook {
  /** The after-images. */
  readonly group = new THREE.Group()
  /** 0 to 1, how deep in it the picture is. */
  depth = 0
  /** 0 to 1, how hard the player burns. With a full meter they glow on every beat, and what they saved keeps glowing quietly. */
  heat = 0
  private readonly echoes: readonly Echo[]
  /** Real seconds since it last started or stopped. */
  private since = Infinity
  private on = false
  /** True if it started with a shock wave. */
  private blast = false
  private untilEcho = 0
  private clock = 0

  /** `echoes` is how many after-images there may be at once. */
  constructor(player: Racer, echoes: number) {
    this.echoes = Array.from({ length: echoes }, () => new Echo(player))
    for (const { group } of this.echoes) this.group.add(group)
  }

  turn(on: boolean, blast: boolean): void {
    this.on = on
    this.blast = blast
    this.since = 0
  }

  /** `dt` is real time, and `own` is the player's. */
  update(player: Racer, rider: Rider, { meter, ready, rest }: Overdrive, glow: RoadGlow, sparks: Sparks, dt: number, own: number): void {
    this.since += dt
    this.clock += dt * (BEATS / OVERDRIVE_SECONDS)
    this.depth = damp(this.depth, this.on ? 1 : 0, 9, dt)
    this.heat = Math.max(this.depth, damp(this.heat, ready ? 0.42 * (1 - (this.clock % 1)) : rest ? EMBERS : 0, 14, dt))
    air.uChill.value = this.on ? Math.min(spread(this.since), horizon(meter)) : RETURN.from * Math.max(0, 1 - this.since / RETURN.seconds) ** 3
    if (this.blast) this.shock(rider, glow)
    if (!player.crashed) sparks.embers(rider, own, this.heat)
    if (this.echoes.length > 0) this.trail(player, rider, own)
  }

  /** Everyone it runs over loses their balance. */
  private shock({ s, x }: Rider, glow: RoadGlow): void {
    const left = 1 - this.since / SHOCK.seconds
    if (left <= 0) return
    const size = Math.min(this.since * SHOCK.speed + 1, OVERDRIVE_BLAST) * 2
    glow.light('wave', s, x, size, size, FIRE, left * 6)
    glow.light('wave', s, x, size * 0.86, size * 0.86, STEEL, left * left * 3)
  }

  private trail(player: Racer, { s }: Rider, dt: number): void {
    const { echoes, depth } = this
    this.untilEcho -= dt
    if (this.untilEcho <= 0 && depth > 0.05 && !player.crashed) {
      this.untilEcho = TRAIL.every
      const oldest = echoes.reduce((a, b) => (a.age > b.age ? a : b))
      oldest.take(player, roadMatrix(s, 0, 0, ROAD))
    }
    for (const echo of echoes) {
      echo.age += dt
      const left = 1 - echo.age / (TRAIL.every * echoes.length)
      if (left > 0 && depth > 0.02) echo.show(roadMatrix(s - echo.age * TRAIL.drift, 0, 0, ROAD), TONE.copy(FIRE).multiplyScalar(TRAIL.power * left * depth))
      else echo.group.visible = false
    }
  }

  /** Forgets the last ride. */
  clear(): void {
    this.on = false
    this.blast = false
    this.since = Infinity
    this.depth = 0
    this.heat = 0
    air.uChill.value = 0
    for (const echo of this.echoes) {
      echo.age = Infinity
      echo.group.visible = false
    }
  }

  dispose(): void {
    for (const echo of this.echoes) echo.dispose()
  }
}

const ROAD = new THREE.Matrix4()
const TONE = new THREE.Color()
