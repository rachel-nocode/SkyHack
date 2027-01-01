import * as THREE from 'three'
import { clamp01, damp } from '../sim/math'
import type { Rider } from '../sim/rider'
import type { Actor, RideContext } from './actor'
import { air, darkness } from './atmosphere'
import { EXHAUSTS } from './bike-model'
import type { Flames } from './flames'
import type { GlowRibbons } from './glow-ribbons'
import type { Racer } from './racer'
import type { RoadGlow } from './road-glow'
import type { Sparks } from './sparks'
import { SwingArc, TailTrail } from './trails'
import type { Solid } from './view'

const JET = new THREE.Color('#59b8ff')
/** The jets burn like this in overdrive. */
const BLAZE = new THREE.Color('#ff7a1c')
const HEADLIGHT = new THREE.Color('#fff0d6')
export const TAIL_RED = new THREE.Color('#ff2010')
const BOOST_TRAIL = new THREE.Color('#ff7a2c')
const TONE = new THREE.Color()
/** Where the back tyre meets the road. */
const HEEL = new THREE.Vector3(0, 0.16, 0.98)
const TIP = new THREE.Vector3()
const INVERSE = new THREE.Matrix4()

/** What everyone on the road may draw with, besides their own model. */
export interface Effects {
  glow: RoadGlow
  flames: Flames
  ribbons: GlowRibbons
  sparks: Sparks
  /** Light trails fade while the camera is busy with a takedown. */
  trails: number
}

/** Someone in the race together with everything they drag along: light on the road, trails, spray and smoke. */
export interface Act {
  readonly actor: Actor
  /** What the camera must not fly into. Bikes are small enough to forget about. */
  readonly solid: Solid | null
  update(rider: Rider, context: RideContext, effects: Effects, dt: number): void
  /** Forgets the last ride. */
  clear(): void
  dispose(): void
}

export class BikeAct implements Act {
  readonly actor: Racer
  readonly solid = null
  /** 0 to 1, how hard the nitro burns. */
  boost = 0
  /** The same for overdrive. */
  private blaze = 0
  private readonly trail = new TailTrail()
  private readonly arc = new SwingArc()

  constructor(actor: Racer) {
    this.actor = actor
  }

  update(rider: Rider, context: RideContext, effects: Effects, dt: number): void {
    const { actor, trail, arc } = this
    const { boosting, braking, time } = context
    const { sparks, ribbons } = effects
    this.boost = damp(this.boost, boosting ? 1 : 0, boosting ? 14 : 6, dt)
    this.blaze = context.blaze
    actor.update(rider, context, dt)
    if (!actor.crashed) {
      trail.follow(rider, actor.lean)
      this.lightRoad(rider, effects.glow)
      this.burnNitro(effects.flames, time)
      sparks.tyres(rider, dt, air.uWet.value, braking, this.boost)
    }
    this.drawTrail(ribbons, effects.trails)
    arc.follow(actor, rider, dt)
    arc.draw(ribbons, actor.matrix, this.blaze)
  }

  lightRoad({ s, x, h }: Rider, glow: RoadGlow): void {
    const { boost, blaze, actor } = this
    const near = clamp01(1 - h / 3)
    const dark = darkness(0.8)
    glow.shade(s, x + actor.lean * 0.12, 0.8, 2.3, 0.72 * near * near)
    if (h > 2.4) return
    glow.light('beam', s + 9.5, x, 7, 18, HEADLIGHT, (0.04 + dark * 0.3) * near)
    glow.light('smear', s - 2.1, x, 0.7, 3.4, TAIL_RED, (0.06 + dark * 0.34) * near * (0.4 + air.uWet.value))
    if (boost > 0.05) glow.light('soft', s - 1.7, x, 3.4 + blaze * 1.2, 5.5 + blaze * 1.5, this.jet, boost * (0.35 + dark * 0.5 + blaze * 0.25) * near)
  }

  private get jet(): THREE.Color {
    return TONE.lerpColors(JET, BLAZE, this.blaze)
  }

  private burnNitro(flames: Flames, time: number): void {
    const { boost, blaze, actor: { matrix, weaponTip } } = this
    if (boost < 0.04) return
    // The fire points right at the camera. In slow motion, one that grew and shrank a lot would flash five times a second.
    const pulse = 0.9 + 0.04 * Math.sin(time * 71)
    for (const nozzle of EXHAUSTS) flames.add(matrix, nozzle, (0.35 + boost * 1.15 + blaze * 0.6) * pulse, 0.26 + boost * 0.12 + blaze * 0.12, this.jet)
    if (blaze < 0.04) return
    // The tyre burns too, and so does whatever they are swinging.
    flames.add(matrix, HEEL, blaze * 1.7 * pulse, 0.44, BLAZE)
    flames.add(matrix, TIP.copy(weaponTip).applyMatrix4(INVERSE.copy(matrix).invert()), blaze * 0.9 * pulse, 0.3, BLAZE)
  }

  private drawTrail(ribbons: GlowRibbons, share: number): void {
    const { boost, trail } = this
    TONE.copy(TAIL_RED).lerp(BOOST_TRAIL, boost)
    // By day a tail lamp is too weak to leave a trail, unless the nitro is burning.
    const power = (darkness(0.6) * 0.5 + boost * 0.6) * share
    if (power > 0.04) trail.draw(ribbons, TONE, power, 0.2 + boost * 0.16)
  }

  clear(): void {
    this.actor.recover()
    this.trail.clear()
  }

  dispose(): void {
    this.actor.dispose()
  }
}
