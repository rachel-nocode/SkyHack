import * as THREE from 'three'
import { clamp, clamp01, damp, lerp, smoothstep } from '../sim/math'
import type { RaceEvent } from '../sim/events'
import type { WeaponId } from '../sim/moves'
import { PLAYER_ID, type Race, type RaceInput } from '../sim/race'
import { createRider, isWindingUp, type Rider, type Side } from '../sim/rider'
import { ROAD_HALF_WIDTH, TRACK_LENGTH } from '../sim/track'
import { air, darkness } from './atmosphere'
import { EXHAUSTS, LAMP } from './bike-model'
import { CAST } from './cast'
import { ChaseCamera, type Scene } from './chase-camera'
import { Debris } from './debris'
import { Flames } from './flames'
import { GlowRibbons } from './glow-ribbons'
import { Particles } from './particles'
import { hide, PHOTO, type Photo } from './photo'
import { PICKUP_COLORS, Props } from './props'
import type { Quality } from './quality'
import { createGarage, Racer, type Garage, type RideContext } from './racer'
import { roadPoint, roadSpot, type RoadSpot } from './ribbon'
import { RoadGlow } from './road-glow'
import type { Sculptures } from './sculptures'
import { Sparks } from './sparks'
import type { Stage } from './stage'
import type { Crash } from './takedown-shot'
import { TrafficView } from './traffic-view'
import { SwingArc, TailTrail } from './trails'
import { Weather } from './weather'

const JET = new THREE.Color('#59b8ff')
const HEADLIGHT = new THREE.Color('#fff0d6')
const TAIL_RED = new THREE.Color('#ff2010')
const BOOST_TRAIL = new THREE.Color('#ff7a2c')
const FIREWORKS = ['#ff6b3d', '#ffd166', '#46d2ff', '#ff4f9a', '#fff4de'].map((color) => new THREE.Color(color))
/** Riders further away than this are not worth drawing. */
const RIDER_SIGHT = 520

/** How the poster photo is staged. Places are metres along the road from the rider, metres to the side, and height. */
const PORTRAIT = {
  /** Metres beyond the line, so the chequers run under the back wheel. */
  past: 3,
  from: [5, 3, 0.38],
  to: [0.3, 0, 1.2],
  fov: 38.5,
  /** The street lamps come over to light the rider: one in front, two behind for a bright outline, one above. */
  lamps: [
    { at: [3, 3.6, 4.6], power: 420 }, { at: [-2.6, -2.2, 5], power: 500 },
    { at: [-3, 3, 5], power: 260 }, { at: [0, 0, 9], power: 60 },
  ],
  /** Blurs the road a little, so the bike looks fast. */
  rush: 0.3,
} as const

/** Everything a single racer drags along: the model, the light trail and the swing arc. */
interface Entry {
  racer: Racer
  trail: TailTrail
  arc: SwingArc
  boost: number
}

/**
 * Turns the race's numbers and events into a picture. It never changes the race,
 * so the same race always plays out the same way whatever is drawn.
 */
export class Show {
  readonly camera: ChaseCamera
  readonly weather: Weather
  /** Called when a firework goes off, with how far away it was in metres. */
  onFirework: (distance: number) => void = () => {}
  private readonly stage: Stage
  private readonly garage: Garage
  private readonly entries: Entry[]
  /** Everything that comes and goes during a race, apart from the player and the light on the road. */
  private readonly extras: readonly THREE.Object3D[]
  private readonly traffic: TrafficView
  private readonly props: Props
  private readonly particles: Particles
  private readonly sparks: Sparks
  private readonly debris: Debris
  private readonly flames: Flames
  private readonly ribbons: GlowRibbons
  private readonly glow: RoadGlow
  private readonly focus = new THREE.Vector3()
  private time = 0
  private hurt = 0
  private whiteout = 0
  private drained = 0
  private rush = 0
  /** 1 while a takedown has the stage, and everything that could get in its way steps aside. */
  private watching = 0
  /** Seconds of race time since the player finished on the podium. */
  private celebrating = 0
  private untilFirework = 0

  constructor(stage: Stage, quality: Quality, sculptures: Sculptures, race: Race) {
    this.stage = stage
    this.garage = createGarage(sculptures, quality.id === 'low' ? 1 : 0)
    this.camera = new ChaseCamera(stage.camera)
    this.weather = new Weather(quality)
    this.traffic = new TrafficView()
    this.props = new Props(race.pickups.map((pickup) => pickup.kind))
    this.particles = new Particles(Math.round(1400 * quality.particles))
    this.sparks = new Sparks(this.particles, quality.particles)
    this.debris = new Debris(Math.round(70 * quality.particles))
    this.flames = new Flames(24)
    this.ribbons = new GlowRibbons(900)
    this.glow = new RoadGlow(140)
    const canvas = quality.id === 'low' ? 512 : 1024
    this.entries = CAST.map((look, id) => {
      const racer = new Racer(look, this.garage, id === PLAYER_ID ? canvas * 2 : canvas)
      racer.onImpact = ({ at, force, slide }, bike) => this.scuff(roadSpot(at, racer.spot.s, SPOT), force, slide, bike, id)
      return { racer, trail: new TailTrail(), arc: new SwingArc(), boost: 0 }
    })
    this.extras = [
      ...this.entries.filter((_, id) => id !== PLAYER_ID).map(({ racer }) => racer.group), this.traffic.group, this.props.group,
      this.debris.mesh, this.flames.mesh, this.ribbons.mesh, this.particles.group, this.weather.group,
    ]
    stage.world.scene.add(this.player.group, this.glow.mesh, ...this.extras)
  }

  /** Puts everyone back on their bikes for a new race. */
  reset(): void {
    for (const { racer, trail } of this.entries) {
      racer.recover()
      // Anyone already out of this race counts as left far behind.
      racer.spot.s = -1e6
      trail.clear()
    }
    this.particles.clear()
    this.debris.clear()
    this.weather.calm()
    this.hurt = 0
    this.whiteout = 0
    this.drained = 0
  }

  racer(id: number): Racer {
    return this.entries[id].racer
  }

  // --- Events -------------------------------------------------------------

  handle(event: RaceEvent, race: Race): void {
    const { camera, sparks, player } = this
    switch (event.type) {
      case 'hit':
        this.showHit(event, race)
        break
      case 'blocked': {
        const spot = this.contact(race, event.rider)
        sparks.clash(spot, race.player.v, event.side, 18, true)
        this.racer(event.rider).pose.jolt(event.side, 1.6)
        camera.shake(0.22)
        break
      }
      case 'knockout':
        this.showKnockout(event, race)
        break
      case 'wreck': {
        const { player: rider } = race
        this.racer(PLAYER_ID).crash(rider, { side: event.side, shove: 5.5, lift: 5.4, overEdge: false })
        this.scatter(rider, event.side, 16)
        sparks.burst(spotOf(rider, 0.7), rider.v, 46)
        camera.shake(1)
        this.hurt = 0.6
        this.drained = 1
        break
      }
      case 'respawn':
        player.recover()
        player.blink(race.player.safe)
        this.entries[PLAYER_ID].trail.clear()
        this.whiteout = 0.5
        this.drained = 0
        break
      case 'tell':
        sparks.warn(this.weaponSpot(event.rider), race.rider(event.rider).v)
        break
      case 'scrape':
        this.showScrape(event.rider, event.side, event.force, race)
        break
      case 'bump':
        sparks.burst(spotOf(race.player, 0.6), race.player.v, 16)
        camera.shake(0.42)
        this.hurt = Math.max(this.hurt, 0.25)
        break
      case 'nearMiss':
        camera.shake(0.16)
        camera.punch(5)
        this.rush = Math.max(this.rush, 0.8)
        break
      case 'land':
        this.showLanding(event.rider, event.force, race)
        break
      case 'leap':
        this.weather.strike(race.player.s, true)
        camera.punch(12)
        break
      case 'pad':
      case 'boost':
        camera.punch(event.type === 'pad' ? 14 : 9)
        camera.shake(0.2)
        this.rush = 1
        sparks.kickOff(race.player)
        break
      case 'pickup':
        sparks.collect(spotOf(race.player, 0.9), race.player.v, new THREE.Color(PICKUP_COLORS[event.kind]))
        camera.punch(4)
        break
      case 'weaponBroke':
        sparks.burst(this.weaponSpot(PLAYER_ID), race.player.v, 22)
        break
      case 'blast':
        sparks.explode({ s: event.s, x: event.x, h: 0.3 }, race.player.v * 0.45)
        camera.shake(event.hitPlayer ? 0.9 : 0.55)
        if (event.hitPlayer) {
          this.hurt = 0.7
          player.blink(race.player.safe)
        }
        break
      case 'leaderEnraged': {
        const spot = this.racer(race.rivals.length).spot
        sparks.shockwave({ ...spot, h: spot.h + 1 }, race.player.v, new THREE.Color('#ff4f9a'), 5)
        camera.shake(0.4)
        break
      }
      case 'finish':
        camera.switchTo('finish', false)
        break
    }
  }

  private get player(): Racer {
    return this.entries[PLAYER_ID].racer
  }

  private showHit(event: Extract<RaceEvent, { type: 'hit' }>, race: Race): void {
    const { attacker, victim, side, heavy, counter, kind } = event
    const spot = this.contact(race, attacker === PLAYER_ID ? victim : attacker)
    const strong = heavy || counter
    this.sparks.clash(spot, race.player.v, side, strong ? 34 : 18, false)
    if (strong) this.sparks.shockwave(spot, race.player.v, new THREE.Color(counter ? '#8fe4ff' : '#ffd9a0'), 3)
    this.sparks.chips(spot, race.player.v, side, new THREE.Color(CAST[victim].livery.accent), strong ? 12 : 6)
    this.racer(victim).hurt(side, strong ? 5.2 : kind === 'kick' ? 4 : 2.8)
    this.camera.shake(strong ? 0.5 : 0.28)
    if (victim === PLAYER_ID) {
      this.hurt = Math.max(this.hurt, heavy ? 0.9 : 0.6)
      this.camera.shake(0.25)
    }
  }

  private showKnockout(event: Extract<RaceEvent, { type: 'knockout' }>, race: Race): void {
    const { rider: id, side, cause, overEdge } = event
    const rider = race.rider(id)
    const { racer } = this.entries[id]
    const outward = Math.max(1, ROAD_HALF_WIDTH + 1.6 - Math.abs(rider.x))
    racer.crash(rider, {
      side, overEdge,
      // Over the barrier needs enough height to clear it and enough push to get there.
      shove: overEdge ? clamp(outward * 1.5, 7, 13) : cause === 'traffic' ? 3.4 : 5.4,
      lift: overEdge ? 6.2 : cause === 'mine' ? 8 : cause === 'traffic' ? 6 : 4.4,
    })
    this.scatter(rider, side, cause === 'traffic' ? 16 : 10)
    this.sparks.burst(spotOf(rider, 0.8), rider.v, 40)
    this.sparks.shockwave(spotOf(rider, 1), rider.v, new THREE.Color('#ffc58a'), 5)
    this.camera.shake(0.6)
  }

  private showScrape(id: number, side: Side, force: number, race: Race): void {
    const rider = race.rider(id)
    this.sparks.scrape({ s: rider.s, x: side * (ROAD_HALF_WIDTH - 0.1), h: rider.h + 0.65 }, rider.v, side, clamp(force * 2.4, 8, 26))
    if (id === PLAYER_ID) this.camera.shake(clamp(force * 0.045, 0.1, 0.4))
  }

  private showLanding(id: number, force: number, race: Race): void {
    const rider = race.rider(id)
    this.racer(id).land(force)
    if (force < 3) return
    this.sparks.touchDown(rider, force)
    if (id === PLAYER_ID) this.camera.shake(clamp(force * 0.045, 0.1, 0.62))
  }

  private scatter(rider: Rider, side: Side, count: number): void {
    const { livery } = CAST[rider.id]
    const common = { s: rider.s, x: rider.x, h: rider.h + 0.7, vs: rider.v * 0.8, vx: side * 3, vh: 3, spread: 5 }
    this.debris.burst({ ...common, count: Math.ceil(count * 0.6), size: 0.34, color: new THREE.Color(livery.paint) })
    this.debris.burst({ ...common, count: Math.ceil(count * 0.4), size: 0.24, color: new THREE.Color(livery.accent) })
  }

  /** A body or bike hitting the road during a crash. */
  private scuff(spot: RoadSpot, force: number, slide: number, bike: boolean, id: number): void {
    if (bike) {
      if (slide > 5 && Math.random() < 0.5) this.sparks.skid(spot, slide)
      return
    }
    if (force > 2.6) this.sparks.dust(spot, slide * 0.4, clamp(force * 0.12, 0.3, 1))
    if (force > 5 && id === PLAYER_ID) this.camera.shake(0.18)
  }

  /** The point between two riders where a blow lands. */
  private contact(race: Race, id: number): RoadSpot {
    const rival = race.rider(id)
    const { player } = race
    return { s: (rival.s + player.s) / 2 + 0.15, x: lerp(player.x, rival.x, 0.6), h: Math.max(rival.h, player.h) + 1.15 }
  }

  private weaponSpot(id: number): RoadSpot {
    const { racer } = this.entries[id]
    return roadSpot(racer.weaponTip, racer.spot.s, { s: 0, x: 0, h: 0 })
  }

  // --- Every frame --------------------------------------------------------

  /** `dt` is real time. The race has already moved on by `dt * race.pace`. */
  update(race: Race, input: RaceInput, dt: number): void {
    const raceDt = dt * race.pace
    this.time += raceDt
    this.watching = damp(this.watching, race.takedown ? 1 : 0, 9, dt)
    this.celebrating = race.phase === 'finished' && race.place <= 3 ? this.celebrating + raceDt : 0
    const { player } = race
    this.glow.begin()
    this.flames.begin()
    this.ribbons.begin(this.stage.camera.position)
    for (const entry of this.entries) this.updateEntry(entry, race, input, raceDt)
    this.aimHeadlight()
    this.traffic.update(race.traffic.vehicles, this.glow, this.time)
    this.props.update(race, player.s, this.time, this.glow, 1 - this.watching)
    this.debris.update(raceDt)
    if (this.celebrating > 0) this.celebrate(raceDt)

    this.moveCamera(race, dt)
    const { spot } = this.player
    this.stage.world.update(roadPoint(spot.s + 7, 0, 0, this.focus), this.stage.camera.position, spot.s, raceDt)
    this.weather.update(spot.s, this.camera.travel, raceDt, this.ribbons)
    this.particles.update(raceDt, this.camera.travel)
    this.glow.end()
    this.flames.end()
    this.ribbons.end()
    this.focusLens(race, dt)
  }

  private updateEntry(entry: Entry, race: Race, input: RaceInput, dt: number): void {
    const { racer, trail, arc } = entry
    const id = this.entries.indexOf(entry)
    const rider = race.rider(id)
    const isPlayer = id === PLAYER_ID
    const away = rider.s - race.player.s
    const gone = rider.state === 'down' && (racer.spot.h < -45 || racer.spot.s < race.player.s - 70)
    racer.group.visible = !gone && away > -90 && away < RIDER_SIGHT
    if (!racer.group.visible) return
    racer.setDistance(roadPoint(racer.spot.s, racer.spot.x, racer.spot.h, POINT).distanceTo(this.stage.camera.position))

    const boosting = rider.state === 'ride' && (isPlayer ? race.boosting || rider.surge > 0 : rider.surge > 0 || rider.v > 72)
    entry.boost = damp(entry.boost, boosting ? 1 : 0, boosting ? 14 : 6, dt)
    racer.update(rider, this.rideContext(rider, race, input, boosting), dt)
    if (!racer.crashed) {
      trail.follow(rider, racer.lean)
      this.lightRoad(rider, racer, entry.boost)
      this.burnNitro(racer, entry.boost)
      this.sparks.tyres(rider, dt, air.uWet.value, isPlayer && input.brake, entry.boost)
    }
    this.drawTrail(trail, entry.boost)
    arc.follow(racer, rider, dt)
    arc.draw(this.ribbons, racer.matrix)
  }

  private rideContext(rider: Rider, race: Race, input: RaceInput, boosting: boolean): RideContext {
    const isPlayer = rider.id === PLAYER_ID
    const rival = isPlayer ? null : race.rivals[rider.id - 1]
    const near = Math.abs(rider.s - race.player.s) < 9
    const guarding = rival !== null && rival.profile.guards && rival.state === 'ride' && near && !isWindingUp(rival) && rival.attack === null
    return {
      boosting, guarding,
      braking: isPlayer ? input.brake : false,
      steer: isPlayer ? input.steer : clamp(rider.vx / 8, -1, 1),
      // Rises out of the saddle and lifts the weapon.
      cheer: isPlayer ? smoothstep(0, 0.6, this.celebrating) : 0,
      time: this.time,
      pace: race.pace,
    }
  }

  private lightRoad(rider: Rider, racer: Racer, boost: number): void {
    const { glow } = this
    const { s, x, h } = rider
    const near = clamp01(1 - h / 3)
    const dark = darkness(0.8)
    glow.shade(s, x + racer.lean * 0.12, 0.8, 2.3, 0.72 * near * near)
    if (h > 2.4) return
    glow.light('beam', s + 9.5, x, 7, 18, HEADLIGHT, (0.04 + dark * 0.3) * near)
    glow.light('smear', s - 2.1, x, 0.7, 3.4, TAIL_RED, (0.06 + dark * 0.34) * near * (0.4 + air.uWet.value))
    if (boost > 0.05) glow.light('soft', s - 1.7, x, 3.4, 5.5, JET, boost * (0.35 + dark * 0.5) * near)
  }

  /** The player's headlight lights up whatever is ahead: rivals, trucks, signs. */
  private aimHeadlight(): void {
    const { matrix, crashed } = this.player
    const dark = darkness(0.8)
    POINT.copy(LAMP).applyMatrix4(matrix)
    air.uBeam.value.set(POINT.x, POINT.y, POINT.z, crashed ? 0 : dark * 1100)
    air.uBeamDir.value.set(0, -0.03, -1).transformDirection(matrix)
  }

  private burnNitro(racer: Racer, boost: number): void {
    if (boost < 0.04) return
    const pulse = 0.86 + 0.14 * Math.sin(this.time * 71)
    for (const nozzle of EXHAUSTS) this.flames.add(racer.matrix, nozzle, (0.35 + boost * 1.15) * pulse, 0.26 + boost * 0.12, JET)
  }

  private drawTrail(trail: TailTrail, boost: number): void {
    const dark = darkness(0.6)
    TONE.copy(TAIL_RED).lerp(BOOST_TRAIL, boost)
    // By day a tail lamp is too weak to leave a trail, unless the nitro is burning.
    const power = (dark * 0.5 + boost * 0.6) * (1 - 0.8 * this.watching)
    if (power > 0.04) trail.draw(this.ribbons, TONE, power, 0.2 + boost * 0.16)
  }

  private moveCamera(race: Race, dt: number): void {
    const { camera } = this
    const { player } = race
    const racer = this.player
    if (camera.mode === 'chase' && player.state === 'down') camera.switchTo('wreck', false)
    else if (camera.mode === 'wreck' && player.state !== 'down') camera.switchTo('chase', true)
    camera.update({
      subject: { spot: racer.spot, speed: player.v, drift: player.vx, lean: racer.lean, boost: this.entries[PLAYER_ID].boost },
      fight: this.nearestFight(race),
      crash: this.crash(race),
      vehicles: race.traffic.vehicles,
    }, dt)
  }

  private crash({ takedown }: Race): Crash | null {
    if (!takedown) return null
    const { spot, wreckSpot } = this.racer(takedown.rival.id)
    return { takedown, rider: spot, bike: wreckSpot }
  }

  private nearestFight(race: Race): Scene['fight'] {
    let x = 0
    let power = 0
    for (const rival of race.rivals) {
      if (rival.state === 'down') continue
      const near = clamp01(1.3 - Math.abs(rival.s - race.player.s) / 9) * clamp01(1.6 - Math.abs(rival.x - race.player.x) / 6)
      if (near <= power) continue
      power = near
      x = rival.x - race.player.x
    }
    return { x: clamp(x, -4, 4), power: clamp01(power) }
  }

  /** A white-out, like a camera going off in your face. */
  flash(): void {
    this.whiteout = 1
  }

  /**
   * The rider's portrait for the poster, staged at the finish line with nobody else in the way. It borrows the
   * player's own model and the world around it, so take it just before an ordinary frame, which puts it all back.
   */
  photograph(weapon: WeaponId): Photo {
    const { stage, glow, player: racer } = this
    const { world, post: { lens } } = stage
    const rider: Rider = { ...createRider(PLAYER_ID, 100, weapon), s: TRACK_LENGTH + PORTRAIT.past, v: 46 }
    const place = ([along, x, h]: readonly [number, number, number], out: THREE.Vector3) => roadPoint(rider.s + along, x, h, out)
    const camera = new THREE.PerspectiveCamera(PORTRAIT.fov, PHOTO.width / PHOTO.height, 0.12, 4200)
    place(PORTRAIT.from, camera.position)
    camera.lookAt(place(PORTRAIT.to, POINT))

    racer.recover()
    racer.pose.hand = 1
    racer.setDistance(camera.position.distanceTo(place([0, 0, 1], POINT)))
    // Long enough for the arm to come all the way up.
    for (let time = 0; time < 1; time += 1 / 60) {
      racer.update(rider, { boosting: false, braking: false, steer: 0, guarding: false, cheer: 1, time, pace: 1 }, 1 / 60)
    }

    world.update(place([0, 0, 0], this.focus), camera.position, rider.s, 0)
    world.airships.group.visible = false
    glow.begin()
    this.lightRoad(rider, racer, 0)
    glow.end()
    PORTRAIT.lamps.forEach(({ at, power }, i) => {
      const { x, y, z } = place(at, POINT)
      air.uLamps.value[i].set(x, y, z, power)
    })
    air.uRush.value = PORTRAIT.rush
    Object.assign(lens, { rush: 0, hurt: 0, flash: 0, saturation: 1 })
    lens.focus.set(0.5, 0.5)

    const bringBack = hide(this.extras)
    racer.group.visible = true
    const photo = stage.photograph(camera, racer.group)
    bringBack()
    return photo
  }

  /** Fireworks for a podium finish, always on the side the camera is facing. */
  private celebrate(dt: number): void {
    this.untilFirework -= dt
    if (this.untilFirework > 0) return
    this.untilFirework = 0.3 + Math.random() * 0.55
    const { spot } = this.player
    const { camera } = this.stage
    const facing = Math.sign(roadSpot(camera.getWorldDirection(POINT).multiplyScalar(20).add(camera.position), spot.s, SPOT).s - this.camera.at) || 1
    const distance = 38 + Math.random() * 50
    const side = Math.random() < 0.5 ? -1 : 1
    this.sparks.firework(
      { s: spot.s + facing * distance, x: side * (9 + Math.random() * 22), h: 15 + Math.random() * 17 },
      FIREWORKS[Math.floor(Math.random() * FIREWORKS.length)],
    )
    this.onFirework(distance)
  }

  private focusLens(race: Race, dt: number): void {
    const { lens } = this.stage.post
    const { player } = race
    const danger = player.health < 30 && race.phase === 'racing' ? 0.2 + 0.1 * Math.sin(this.time * 6) : 0
    this.hurt = damp(this.hurt, danger, 2.6, dt)
    this.whiteout = Math.max(0, this.whiteout - dt * 2.2)
    this.rush = damp(this.rush, 0, 1.8, dt)
    const speed = this.camera.travel.length()
    // The shutter stays open for a set time, so slow motion comes out crisp.
    air.uRush.value = Math.min(1.7, speed / 58)
    lens.rush = clamp01(clamp01((speed - 48) / 60) + this.rush * 0.5)
    lens.focus.copy(this.camera.focus)
    lens.hurt = this.hurt
    lens.flash = this.whiteout
    const slow = race.phase === 'racing' ? 1 - race.pace : 0
    lens.saturation = damp(lens.saturation, 1 - this.drained * 0.55 - slow * 0.12, 7, dt)
  }

  /** Where something on the road is on screen, from 0 to 1, or null when it is behind the camera. */
  locate(spot: RoadSpot): { x: number; y: number } | null {
    const { camera } = this.stage
    roadPoint(spot.s, spot.x, spot.h, POINT)
    if (POINT.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.5) return null
    POINT.project(camera)
    return { x: POINT.x * 0.5 + 0.5, y: 0.5 - POINT.y * 0.5 }
  }

  dispose(): void {
    for (const { racer } of this.entries) racer.dispose()
    for (const part of [this.weather, this.traffic, this.props, this.particles, this.debris, this.flames, this.ribbons, this.glow]) part.dispose()
  }
}

const SPOT: RoadSpot = { s: 0, x: 0, h: 0 }
const POINT = new THREE.Vector3()
const TONE = new THREE.Color()

function spotOf(rider: Rider, lift: number): RoadSpot {
  return { s: rider.s, x: rider.x, h: rider.h + lift }
}
