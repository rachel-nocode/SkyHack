import { clamp } from './math'
import type { Side } from './rider'
import type { Rng } from './rng'
import { LANES, type Track } from './track'

export type VehicleKind = 'coupe' | 'van' | 'truck' | 'bus'

export interface Vehicle {
  id: number
  kind: VehicleKind
  s: number
  x: number
  v: number
  halfLength: number
  halfWidth: number
  height: number
  /** True once the player has gone by, so a near miss counts once. */
  passed: boolean
  paint: number
}

/** A vehicle that was sent flying. It is out of everybody's way from then on. */
export interface Flung {
  vehicle: Vehicle
  side: Side
  /** Seconds since it left the road. */
  age: number
}

interface VehicleShape {
  halfLength: number
  halfWidth: number
  height: number
  speed: readonly [number, number]
}

export const VEHICLE_SHAPES: Record<VehicleKind, VehicleShape> = {
  coupe: { halfLength: 2.25, halfWidth: 0.94, height: 1.3, speed: [28, 33] },
  van: { halfLength: 2.6, halfWidth: 1.02, height: 2.2, speed: [25, 29] },
  truck: { halfLength: 6.2, halfWidth: 1.25, height: 3.7, speed: [22, 26] },
  bus: { halfLength: 5.6, halfWidth: 1.25, height: 3.2, speed: [23, 27] },
}

const MIX: readonly VehicleKind[] = ['coupe', 'coupe', 'coupe', 'van', 'van', 'truck', 'bus']
const SIGHT = 430
/** Nobody drives this close to a broken bridge. */
const ROAD_CLOSED = 140
/** By then, whatever was sent flying is a long way down. */
const FLIGHT_SECONDS = 3

/** Slow traffic to weave through, thinned out so there is always a way past. */
export class Traffic {
  readonly vehicles: Vehicle[] = []
  readonly flung: Flung[] = []
  /** How many vehicles there may be at once. */
  crowd = 11
  private nextId = 1
  private readonly track: Track
  private readonly rng: Rng

  constructor(track: Track, rng: Rng) {
    this.track = track
    this.rng = rng
  }

  step(playerS: number, dt: number): void {
    const { gaps, length } = this.track.course
    for (const vehicle of this.vehicles) vehicle.s += vehicle.v * dt
    for (const each of this.flung) {
      each.vehicle.s += each.vehicle.v * dt
      each.age += dt
    }
    if (this.flung[0]?.age > FLIGHT_SECONDS) this.flung.shift()
    for (let i = this.vehicles.length - 1; i >= 0; i -= 1) {
      const { s } = this.vehicles[i]
      const blocked = gaps.some((gap) => s > gap.from - ROAD_CLOSED + 40 && s < gap.to)
      if (s < playerS - 45 || s > length - 60 || blocked) this.vehicles.splice(i, 1)
    }
    if (this.vehicles.length < this.crowd) this.trySpawn(playerS, playerS < 60 ? 170 : 290)
  }

  /** Sends a vehicle over the barrier, carried along at `speed`. */
  fling(vehicle: Vehicle, side: Side, speed: number): void {
    this.vehicles.splice(this.vehicles.indexOf(vehicle), 1)
    this.flung.push({ vehicle: { ...vehicle, v: speed }, side, age: 0 })
  }

  /** Distance to the nearest vehicle ahead that overlaps a path at `x`. */
  clearAhead(s: number, x: number, margin: number): number {
    let nearest = Infinity
    for (const vehicle of this.vehicles) {
      const ahead = vehicle.s - s
      if (ahead < -vehicle.halfLength - 1 || ahead > nearest) continue
      if (Math.abs(vehicle.x - x) < vehicle.halfWidth + margin) nearest = Math.max(0, ahead - vehicle.halfLength)
    }
    return nearest
  }

  private trySpawn(playerS: number, nearest: number): void {
    const s = playerS + this.rng.range(nearest, SIGHT)
    if (!this.allowedAt(s, playerS)) return
    const x = this.rng.pick(LANES)
    const kind = this.rng.pick(MIX)
    const shape = VEHICLE_SHAPES[kind]
    const near = this.vehicles.filter((other) => Math.abs(other.s - s) < 46)
    const sameLane = this.vehicles.some(
      (other) => other.x === x && Math.abs(other.s - s) < other.halfLength + shape.halfLength + 30,
    )
    if (sameLane || near.length >= 2) return
    this.vehicles.push({
      id: this.nextId,
      kind,
      s,
      x,
      v: this.rng.range(shape.speed[0], shape.speed[1]),
      halfLength: shape.halfLength,
      halfWidth: shape.halfWidth,
      height: shape.height,
      passed: false,
      paint: Math.floor(this.rng.next() * 64),
    })
    this.nextId += 1
  }

  /** Works out where the player will catch this vehicle, and keeps set pieces clear. */
  private allowedAt(s: number, playerS: number): boolean {
    const { gaps, length } = this.track.course
    const meetsAt = s + clamp(s - playerS, 0, SIGHT)
    const beforeGap = gaps.some((gap) => s < gap.to && meetsAt > gap.from - ROAD_CLOSED)
    return s > 150 && !beforeGap && meetsAt < length - 240
  }
}
