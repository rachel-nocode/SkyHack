import { BIKE } from '../sim/bodies'
import { clamp, lerp, smoothstep } from '../sim/math'
import type { Takedown } from '../sim/race'
import type { Side } from '../sim/rider'
import type { Rival } from '../sim/rival'
import { ROAD_HALF_WIDTH } from '../sim/track'
import { addView, createView, heightOver, mixView, WALL, type Solid, type View } from './view'
import type { RoadSpot } from './ribbon'

/** What the camera looks at in a takedown. The two spots keep moving as the crash plays out. */
export interface Crash {
  takedown: Takedown
  rider: RoadSpot
  bike: RoadSpot
}

const SWING_OUT = 0.48
const SWING_BACK = 0.5
/** The camera is behind the player again this long before time runs at full speed. */
const EARLY = 0.08
/** Metres from the crash to the camera, before anything flies apart. */
const RADIUS = 4.3
/** How much further back it stands for every metre a car or a truck is longer than a bike. */
const STEP_BACK = 0.92
/** Traffic this far ahead of the crash will still drift back through the shot. */
const DRIFT_BACK = 16

/**
 * Swings out to one side of a crashing rival and circles them. The side is picked once,
 * where there is the most room, and kept until the takedown is over.
 */
export class TakedownShot {
  /** How much of the picture belongs to the crash, from 0 (the normal view) to 1. */
  share = 0
  private readonly shot = createView()
  private filming: Takedown | null = null
  private flank: Side = 1
  /** The last frame, without the takedown and with it. */
  private readonly normal = createView()
  private readonly shown = createView()
  /** How far apart those two were when this takedown began. */
  private readonly start = createView()

  /** Mixes the crash into `view`, which holds the picture the camera would show without it. */
  blend(view: View, crash: Crash | null, solids: readonly Solid[], aspect: number): void {
    if (crash?.takedown !== this.filming) {
      this.filming = crash?.takedown ?? null
      // A second rival can go down in the middle of a takedown. The camera then swings from one to the other.
      mixView(this.start, this.shown, 1)
      addView(this.start, this.normal, -1)
      if (crash) this.flank = roomiestFlank(crash, solids)
    }
    mixView(this.normal, view, 1)
    this.share = 0
    if (crash) this.film(view, crash, solids, aspect)
    mixView(this.shown, view, 1)
  }

  private film(view: View, crash: Crash, solids: readonly Solid[], aspect: number): void {
    const { age, left } = crash.takedown
    const out = smoothstep(0, SWING_OUT, age)
    this.share = out * smoothstep(EARLY, EARLY + SWING_BACK, left)
    this.compose(crash, aspect)
    addView(view, this.start, 1 - out)
    mixView(view, this.shot, this.share)
    view.eye.h = lerp(view.eye.h, heightOver(view.eye, solids), smoothstep(0, 0.25, this.share))
  }

  private compose({ takedown: { rival, age, overEdge }, rider, bike }: Crash, aspect: number): void {
    const { shot: { eye, look }, shot, flank } = this
    const apart = Math.min(6, Math.hypot(rider.s - bike.s, rider.x - bike.x))
    look.s = lerp(bike.s, rider.s, 0.6)
    look.x = lerp(bike.x, rider.x, 0.6)
    look.h = lerp(bike.h, rider.h, 0.6)

    const angle = lerp(0.6, 1.4, smoothstep(0, 1.6, age))
    // Tall screens are narrow, so they stand further back to fit both the rider and the bike.
    const size = sizeOf(rival)
    const radius = (RADIUS + apart * 0.35 + clamp(1.15 - aspect, 0, 0.6) * 2.4) * size
    eye.x = clamp(look.x + flank * Math.sin(angle) * radius, -WALL, WALL)
    // Against the barrier there is less room to the side, so it backs off along the road instead.
    const across = Math.min(radius * 0.96, Math.abs(eye.x - look.x))
    eye.s = look.s - Math.sqrt(radius * radius - across * across)
    // Low for drama. Over the edge it has to see past the barrier, and follow the fall.
    eye.h = overEdge ? lerp(2, 2.7, smoothstep(0.2, 1.2, age)) : lerp(1.5, 0.8, smoothstep(0, 0.9, age))
    // A crash in the middle of a jump is filmed from up there.
    eye.h += Math.max(0, look.h - 1.6) * 0.8 + (size - 1) * 0.5

    const distance = Math.hypot(eye.s - look.s, eye.x - look.x, eye.h - look.h)
    const reach = Math.max(1.9 + apart * 0.2, (0.8 + apart * 0.3) / aspect) * size
    shot.fov = clamp(2 * Math.atan(reach / distance) * (180 / Math.PI), 26, 70)
    shot.roll = flank * -0.07
  }
}

/** 1 for a bike, and more for anything that needs a wider shot. */
const sizeOf = ({ body }: Rival) => 1 + ((body.halfLength - BIKE.halfLength) * STEP_BACK * 2) / RADIUS

/** Away from where the rival is thrown, unless traffic or the barrier is in the way there. */
function roomiestFlank({ takedown: { side, rival }, rider }: Crash, solids: readonly Solid[]): Side {
  const reach = RADIUS * 0.8
  const trouble = (flank: Side) => {
    // Anything between the camera and the crash hides it, or gets run into.
    const inTheWay = solids.filter(({ s, x, halfWidth, halfLength }) => {
      const across = (x - rider.x) * flank
      return across > -0.3 && across < reach + 0.8 + halfWidth
        && s + halfLength > rider.s - RADIUS * sizeOf(rival) - 1
        && s - halfLength < rider.s + DRIFT_BACK
    })
    const squeezed = Math.max(0, Math.abs(rider.x + flank * reach) - ROAD_HALF_WIDTH)
    return Math.max(0, ...inTheWay.map(({ height }) => height)) + squeezed + (flank === side ? 1 : 0)
  }
  return trouble(1) < trouble(-1) ? 1 : -1
}
