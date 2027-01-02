import type * as THREE from 'three'
import type { Rider, Side } from '../sim/rider'
import type { RoadSpot } from './ribbon'

/** What the race is doing around someone, beyond their own numbers. */
export interface RideContext {
  boosting: boolean
  braking: boolean
  steer: number
  guarding: boolean
  cheer: number
  /** 0 to 1, how hard overdrive makes them burn. */
  blaze: number
  time: number
  /** How fast race time runs: below 1 in slow motion. */
  pace: number
}

/** What throws someone off the road. */
export interface Blow {
  side: Side
  /** Metres a second sideways and up. */
  shove: number
  lift: number
  overEdge: boolean
}

/** Anyone in the race, as far as the picture is concerned: a rider on a bike, or something a lot bigger. */
export interface Actor {
  readonly group: THREE.Group
  /** Their place in the world this frame. */
  readonly matrix: THREE.Matrix4
  /** Where on the road the middle of them is, also in a crash. */
  readonly spot: RoadSpot
  /** Where whatever they rode in is, once the two have come apart. */
  readonly wreckSpot: RoadSpot
  readonly lean: number
  readonly crashed: boolean
  /** The end of whatever they swing. Nothing, for someone who swings a whole car. */
  readonly weaponTip: THREE.Vector3 | null
  /** Picks a model with as much detail as this many metres from the camera calls for. */
  setDistance(metres: number): void
  /** Rocks to one side. */
  jolt(side: Side, power: number): void
  /** The same, with a flash of light. */
  hurt(side: Side, power: number): void
  land(force: number): void
  crash(rider: Rider, blow: Blow): void
  recover(): void
  /** `dt` is race time, so slow motion slows everything about them too. */
  update(rider: Rider, context: RideContext, dt: number): void
  dispose(): void
}
