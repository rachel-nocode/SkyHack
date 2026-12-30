import * as THREE from 'three'
import type { Race } from '../sim/race'
import type { Rival } from '../sim/rival'
import type { Fighter } from '../sim/roster'
import { BikeAct, type Act, type Effects } from './act'
import type { RideContext } from './actor'
import type { Art } from './art'
import { lookOf, PLAYER_LOOK, type Look } from './cast'
import { MachineAct } from './machine-act'
import { Passenger } from './passenger'
import { createGarage, Racer, type Garage } from './racer'
import { roadPoint, roadSpot, type RoadSpot } from './ribbon'
import type { Impact } from './tumble'
import type { Solid } from './view'
import { Wardrobe } from './wardrobe'

/** Nobody further away than this is worth drawing. */
const SIGHT = 520
const BEHIND = 90
/** The player fills the screen, so their paint gets twice the detail. */
const CLOSE_UP = 2

/** Something hitting the road during a crash. */
export interface Scuff extends Omit<Impact, 'at'> {
  spot: RoadSpot
  /** Metal throws sparks. A body raises dust. */
  metal: boolean
  player: boolean
}

/**
 * Everyone who can turn up on this road, built before the ride starts. A foe gets a model of their kind
 * the moment they join, and it is free for the next one once they are out of sight.
 */
export class Crew {
  /** All the foes, so a photo can send them away in one go. */
  readonly foes = new THREE.Group()
  readonly player: BikeAct
  onScuff: (scuff: Scuff) => void = () => {}
  private readonly garage: Garage
  private readonly wardrobe: Wardrobe
  /** Every model there is, by the name of who it looks like. */
  private readonly acts = new Map<string, Act[]>()
  private readonly looks = new Map<string, Look>()
  /** Who is playing whom right now, by rider id. */
  private readonly parts = new Map<number, Act>()

  constructor(art: Art, simple: boolean) {
    this.garage = createGarage(art, simple ? 1 : 0)
    this.wardrobe = new Wardrobe(art.rider.canvas, simple ? 512 : 1024)
    this.player = new BikeAct(this.createRacer(PLAYER_LOOK, CLOSE_UP, true))
  }

  /** Dresses somebody for the back seat. */
  passenger(look: Look): Passenger {
    return new Passenger(look, this.garage.rider, this.wardrobe.outfit(look.livery).suit, this.garage.sharpest)
  }

  /** Somebody who moves like the player, for a ghost to copy. */
  double(): Racer {
    return this.createRacer(PLAYER_LOOK, CLOSE_UP, false)
  }

  private createRacer(look: Look, sharpness: number, player: boolean): Racer {
    const racer = new Racer(look, this.garage, this.wardrobe.outfit(look.livery, sharpness))
    racer.onImpact = (impact, metal) => this.scuff(racer.spot.s, impact, metal, player)
    return racer
  }

  private scuff(guess: number, { at, force, slide }: Impact, metal: boolean, player: boolean): void {
    this.onScuff({ spot: roadSpot(at, guess, SPOT), force, slide, metal, player })
  }

  private create(fighter: Fighter, copy: number): Act {
    if (fighter.ride && fighter.ride !== 'bike') {
      const act = new MachineAct(fighter, fighter.ride, this.garage)
      act.actor.onImpact = (impact) => this.scuff(act.actor.spot.s, impact, true, false)
      return act
    }
    const look = lookOf(fighter)
    this.looks.set(fighter.name, look)
    // Riders of one kind wear the same colours, but nobody is exactly the same size.
    const bulk = look.shape.bulk * (1 + ((copy + 1) % 3 - 1) * 0.06)
    return new BikeAct(this.createRacer(copy ? { ...look, shape: { ...look.shape, bulk } } : look, 1, false))
  }

  /** Builds whoever these waves need, and lets go of everyone they do not. Slow when there are new faces. */
  hire(waves: ReadonlyArray<readonly Fighter[]>): void {
    const wanted = crowdOf(waves)
    for (const [name, acts] of this.acts) if (!wanted.has(name)) this.dismiss(name, acts)
    for (const [name, { fighter, most }] of wanted) {
      const acts = this.acts.get(name) ?? []
      this.acts.set(name, acts)
      while (acts.length < most) this.add(acts, fighter)
    }
  }

  private add(acts: Act[], fighter: Fighter): Act {
    const act = this.create(fighter, acts.length)
    act.actor.group.visible = false
    this.foes.add(act.actor.group)
    acts.push(act)
    return act
  }

  private dismiss(name: string, acts: readonly Act[]): void {
    for (const act of acts) {
      this.foes.remove(act.actor.group)
      act.dispose()
    }
    this.acts.delete(name)
    const look = this.looks.get(name)
    if (look) this.wardrobe.discard(look.livery)
    this.looks.delete(name)
  }

  /** Everyone back to their places, for a new ride. */
  clear(): void {
    this.parts.clear()
    this.player.clear()
    for (const acts of this.acts.values()) {
      for (const act of acts) {
        act.clear()
        act.actor.group.visible = false
      }
    }
  }

  /** Whoever plays this rider, if they are on the road right now. */
  of(id: number): Act | undefined {
    return id === 0 ? this.player : this.parts.get(id)
  }

  /** Every vehicle the camera has to stay out of. */
  get solids(): Solid[] {
    return [...this.parts.values()].flatMap(({ solid }) => solid ?? [])
  }

  update(race: Race, contextOf: (rival: Rival) => RideContext, effects: Effects, eye: THREE.Vector3, dt: number): void {
    for (const rival of race.rivals) {
      const act = this.parts.get(rival.id) ?? this.cast(rival)
      if (!act) continue
      const { actor } = act
      const { spot, group } = actor
      const away = rival.s - race.player.s
      if (rival.state === 'down' && actor.crashed && (spot.h < -45 || spot.s < race.player.s - 70)) {
        this.release(rival.id, act)
        continue
      }
      group.visible = away > -BEHIND && away < SIGHT
      if (!group.visible) continue
      actor.setDistance(roadPoint(spot.s, spot.x, spot.h, POINT).distanceTo(eye))
      act.update(rival, contextOf(rival), effects, dt)
    }
  }

  /** Finds a model for someone who is new. Anyone already out when the picture starts stays out of it. */
  private cast(rival: Rival): Act | null {
    if (rival.state === 'down') return null
    const { profile } = rival
    const acts = this.acts.get(profile.name) ?? []
    this.acts.set(profile.name, acts)
    const busy = new Set(this.parts.values())
    const act = acts.find((each) => !busy.has(each)) ?? this.add(acts, profile)
    act.clear()
    Object.assign(act.actor.spot, { s: rival.s, x: rival.x, h: rival.h })
    this.parts.set(rival.id, act)
    return act
  }

  private release(id: number, act: Act): void {
    act.actor.group.visible = false
    this.parts.delete(id)
  }

  dispose(): void {
    this.player.dispose()
    for (const acts of this.acts.values()) for (const act of acts) act.dispose()
    this.wardrobe.dispose()
  }
}

/** The most of each kind that can be on the road at the same time: the last of one wave can still be there when the next one comes. */
function crowdOf(waves: ReadonlyArray<readonly Fighter[]>): Map<string, { fighter: Fighter; most: number }> {
  const crowd = new Map<string, { fighter: Fighter; most: number }>()
  waves.forEach((wave, i) => {
    const together = [...(waves[i - 1] ?? []), ...wave]
    for (const fighter of new Set(together)) {
      const count = together.filter(({ name }) => name === fighter.name).length
      const most = Math.max(count, crowd.get(fighter.name)?.most ?? 0)
      crowd.set(fighter.name, { fighter, most })
    }
  })
  return crowd
}

const SPOT: RoadSpot = { s: 0, x: 0, h: 0 }
const POINT = new THREE.Vector3()
