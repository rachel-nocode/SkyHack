import * as THREE from 'three'
import { toneOf } from '../power-icons'
import { isHeavy } from '../sim/bodies'
import { throb } from '../sim/delivery'
import type { KnockoutCause, RaceEvent } from '../sim/events'
import type { Goal } from '../sim/goal'
import { clamp, clamp01, damp, lerp, sideOf, smoothstep } from '../sim/math'
import type { WeaponId } from '../sim/moves'
import type { PowerId } from '../sim/powers'
import { ghostOf } from '../sim/quick-race'
import { NEUTRAL_INPUT, PLAYER_ID, type Race, type RaceInput } from '../sim/race'
import { extraLength, extraWidth, isWindingUp, type Rider, type Side } from '../sim/rider'
import type { Rival } from '../sim/rival'
import { PLAYER_COLORS } from '../sim/roster'
import { ROAD_HALF_WIDTH } from '../sim/track'
import type { Flung } from '../sim/traffic'
import { layoutFor, pulseNow } from '../start-picture'
import type { Effects } from './act'
import type { Actor, Blow, RideContext } from './actor'
import type { Art } from './art'
import { air, darkness } from './atmosphere'
import { LAMP } from './bike-model'
import { WREN_LOOK } from './cast'
import { ChaseCamera, type CameraMode, type Scene } from './chase-camera'
import { Crew, type Scuff } from './crew'
import { Dazzle } from './dazzle'
import { Debris } from './debris'
import { Flames } from './flames'
import { Gates } from './gates'
import { GhostLook } from './ghost-look'
import { GlowRibbons } from './glow-ribbons'
import { BOX_WIDTH, HEART_AT, HeartBox } from './heart-box'
import { mistAround } from './mist'
import { OverdriveLook } from './overdrive-look'
import { Particles } from './particles'
import type { Passenger } from './passenger'
import type { Photo } from './photo'
import { takePortrait } from './portrait'
import { PowerLook } from './power-look'
import { PowerSigns } from './power-signs'
import { PICKUP_COLORS, Props } from './props'
import type { Quality } from './quality'
import type { Racer } from './racer'
import { roadPoint, roadSpot, type RoadSpot } from './ribbon'
import { RoadGlow } from './road-glow'
import { Sparks } from './sparks'
import type { Stage } from './stage'
import type { Crash } from './takedown-shot'
import { paintOf, TrafficView } from './traffic-view'
import { Weather } from './weather'
import { WhiteOut } from './white-out'

/** Riding into a gate that has already shut. Nothing goes anywhere but up. */
const FLATTENED: Blow = { side: 1, overEdge: false, shove: 1.2, lift: 3 }
const FIREWORKS = ['#ff6b3d', '#ffd166', '#46d2ff', '#ff4f9a', '#fff4de'].map((color) => new THREE.Color(color))
/** How big the bang is when something on four wheels goes up, and how hard it takes off. */
const WRECKING = { boom: 1.7, lift: 3.4, shove: 5 } as const
/** Seconds of full flight that everything loose gets, before time stands still on the start screen. */
const SETTLES = 1.6
/** How many seconds it takes the world to go cold: when somebody waits, and when the battery is empty. */
const FREEZES = { waiting: 0.2, lost: 1.6 } as const
/** On the word go the colours run out from the heart: this many screen heights, in this many seconds. After that they fade in where they are still missing. */
const THAW = { reach: 2.4, seconds: 0.62, fades: 0.3 } as const
/** The light of the heart in a cold world reaches this many box widths, between two beats and with every beat. From further away it has to reach further to be seen. */
const WARMS = { close: [0.6, 0.74], far: [1.5, 2.3] } as const
/** After-images of the player in overdrive. */
const ECHOES: Record<Quality['id'], number> = { high: 3, medium: 2, low: 0 }

/**
 * Turns the race's numbers and events into a picture. It never changes the race,
 * so the same race always plays out the same way whatever is drawn.
 */
export class Show {
  readonly camera: ChaseCamera
  readonly weather: Weather
  readonly ghost: GhostLook
  /** Called when a firework goes off, with how far away it was in metres. */
  onFirework: (distance: number) => void = () => {}
  private readonly stage: Stage
  private readonly crew: Crew
  private readonly box = new HeartBox()
  private readonly overdrive: OverdriveLook
  /** Nobody, until the last scene. */
  private passenger: Passenger | null = null
  private readonly traffic: TrafficView
  private readonly props: Props
  private readonly gates = new Gates()
  private readonly signs = new PowerSigns()
  private readonly powers: PowerLook
  private readonly particles: Particles
  private readonly sparks: Sparks
  private readonly debris: Debris
  private readonly flames: Flames
  private readonly ribbons: GlowRibbons
  private readonly glow: RoadGlow
  private readonly effects: Effects
  /** Everything that comes and goes during a race, apart from the player and the light on the road. */
  private readonly extras: readonly THREE.Object3D[]
  private readonly focus = new THREE.Vector3()
  private time = 0
  private hurt = 0
  private readonly dazzle = new Dazzle()
  private readonly white = new WhiteOut(this.dazzle)
  /** Seconds since the last word go. */
  private awake = Infinity
  private drained = 0
  private rush = 0
  /** 1 while a takedown has the stage, and everything that could get in its way steps aside. */
  private watching = 0
  /** Seconds of race time since the player won. */
  private celebrating = 0
  private untilFirework = 0

  constructor(stage: Stage, quality: Quality, art: Art) {
    this.stage = stage
    const simple = quality.id === 'low'
    this.crew = new Crew(art, simple)
    this.crew.onScuff = (scuff) => this.scuff(scuff)
    this.overdrive = new OverdriveLook(this.player, ECHOES[quality.id])
    // There is never a ghost on a road with gates, so one double is enough for both.
    const double = this.crew.double()
    this.ghost = new GhostLook(double)
    this.powers = new PowerLook(this.player, double)
    this.player.mount(this.box.group)
    this.gates.onSlam = (s) => this.slam(s)
    this.camera = new ChaseCamera(stage.camera)
    this.weather = new Weather(quality, this.dazzle)
    this.traffic = new TrafficView(art.traffic, simple)
    this.props = new Props()
    this.particles = new Particles(Math.round(1400 * quality.particles))
    this.sparks = new Sparks(this.particles, quality.particles, this.dazzle)
    this.debris = new Debris(Math.round(70 * quality.particles))
    this.flames = new Flames(24)
    this.ribbons = new GlowRibbons(900)
    this.glow = new RoadGlow(180)
    this.effects = { glow: this.glow, flames: this.flames, ribbons: this.ribbons, sparks: this.sparks, trails: 1 }
    this.extras = [
      this.crew.foes, this.traffic.group, this.props.group, this.gates.group, this.signs.group, this.debris.mesh, this.flames.mesh, this.ribbons.mesh, this.particles.group, this.weather.group,
      this.overdrive.group, this.ghost.group, this.powers.group,
    ]
    stage.world.scene.add(this.player.group, this.glow.mesh, ...this.extras)
  }

  /** Gets ready for a new ride: the place, everything on the road, and the cast. Only a new road takes any time. */
  enter(race: Race): void {
    this.stage.world.enter(race.track)
    this.props.lay(race.pickups)
    this.gates.lay(race)
    this.signs.lay(race)
    this.crew.hire(race.goal.lineup)
    this.crew.clear()
    this.box.group.visible = race.goal.kind === 'delivery' || race.waits
    this.seat(race.goal.kind === 'outing')
    this.particles.clear()
    this.debris.clear()
    this.weather.calm()
    this.overdrive.clear()
    this.ghost.clear()
    this.powers.clear()
    this.hurt = 0
    this.white.light = 0
    this.dazzle.clear()
    this.drained = 0
    this.awake = Infinity
    // Somebody frozen in the middle of a ride has a scarf in the wind and fire in the exhausts.
    for (let t = 0; race.still && t < SETTLES; t += 1 / 30) this.update(race, NEUTRAL_INPUT, 1 / 30)
  }

  /** With somebody on the back seat, there is nothing to fight for. */
  private seat(taken: boolean): void {
    if (taken && !this.passenger) {
      this.passenger = this.crew.passenger(WREN_LOOK)
      this.stage.world.scene.add(this.passenger.group)
    }
    if (this.passenger) this.passenger.group.visible = taken
    this.player.atEase = taken
  }

  /** Whoever is on the road under this id, if anyone can see them. */
  actor(id: number): Actor | undefined {
    return this.crew.of(id)?.actor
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
        this.actor(event.rider)?.jolt(event.side, 1.6)
        camera.shake(0.22)
        break
      }
      case 'knockout':
        this.showKnockout(event, race)
        break
      case 'wreck': {
        const { player: rider } = race
        player.crash(rider, { side: event.side, shove: 5.5, lift: 5.4, overEdge: false })
        this.scatter(rider, PLAYER_COLORS, event.side, 16)
        sparks.burst(spotOf(rider, 0.7), rider.v, 46)
        camera.shake(1)
        this.hurt = 0.6
        this.drained = 1
        break
      }
      case 'respawn':
        this.crew.player.clear()
        player.blink(race.player.safe)
        this.white.flash(0.5)
        this.drained = 0
        break
      case 'tell': {
        const tip = tipOf(this.actor(event.rider))
        if (tip) sparks.warn(tip, race.rider(event.rider).v)
        break
      }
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
        sparks.kickOff(race.player, race.overdrive.on)
        break
      case 'pickup':
        sparks.collect(spotOf(race.player, 0.9), race.player.v, new THREE.Color(PICKUP_COLORS[event.kind]))
        camera.punch(4)
        break
      case 'weaponBroke':
        sparks.burst(tipOf(player)!, race.player.v, 22)
        break
      case 'blast':
        sparks.explode({ s: event.s, x: event.x, h: 0.3 }, race.player.v * 0.45, 1)
        camera.shake(event.hitPlayer ? 0.9 : 0.55)
        if (event.hitPlayer) {
          this.hurt = 0.7
          player.blink(race.player.safe)
        }
        break
      case 'batted':
        sparks.clash(spotOf(race.player, 1), race.player.v, event.side, 34, false)
        sparks.shockwave(spotOf(race.player, 1), race.player.v, new THREE.Color('#ffd9a0'), 3)
        camera.shake(0.4)
        break
      case 'crunch':
        this.showCrunch(race.rider(event.rider), race.rider(event.other), event.side)
        break
      case 'tankBurst':
        this.showTankBurst(race.rivals[event.rider - 1], event.tank)
        break
      case 'leaderEnraged': {
        sparks.shockwave(spotOf(race.rider(event.rider), 1), race.player.v, new THREE.Color('#ff4f9a'), 5)
        camera.shake(0.4)
        break
      }
      case 'overdriveReady':
        sparks.collect(spotOf(race.player, 0.9), race.player.v, FIREWORKS[0])
        camera.punch(4)
        break
      case 'overdrive':
        this.showOverdrive(event, race)
        break
      case 'smashed':
        this.showSmash(race.traffic.flung.at(-1)!, race)
        break
      case 'gateShut':
        this.slam(race.track.course.length)
        break
      case 'power':
        this.showPick(event.id, race)
        break
      case 'arc':
        this.showArc(event.from, event.to, race)
        break
      case 'rammed':
        this.showRam(event, race)
        break
      case 'spared':
        this.showSpared(event.side, race)
        break
      case 'charge':
        if (event.from === 'dynamo') this.powers.charge()
        break
      case 'finish':
        camera.switchTo(lastShot(race.goal), false)
        break
    }
  }

  /** A steel door hitting the road. */
  private slam(s: number): void {
    this.sparks.slam(s)
    this.camera.shake(0.85)
  }

  private get player(): Racer {
    return this.crew.player.actor
  }

  /** Lighting a rest again is a smaller moment than setting off a new one. */
  private showOverdrive(event: Extract<RaceEvent, { type: 'overdrive' }>, { player }: Race): void {
    const { overdrive, sparks, camera } = this
    const blast = event.on && event.blast
    overdrive.turn(event.on, blast)
    camera.shake(blast ? 0.5 : 0.3)
    // No flash when it ends: the sky gets its colours back then, and that is bright enough.
    if (!event.on) return
    this.white.flash(blast ? 0.45 : 0.25)
    sparks.ignite(player)
    camera.punch(blast ? 17 : 8)
    this.rush = 1
  }

  /** The sign over this way goes off, and everything in it goes into the rider. */
  private showPick(id: PowerId, { player }: Race): void {
    const tone = new THREE.Color(toneOf(id))
    this.powers.pick(id)
    this.sparks.collect(spotOf(player, 0.9), player.v, tone)
    this.sparks.shockwave(spotOf(player, 0.9), player.v, tone, 6)
    this.camera.punch(11)
    this.rush = 1
  }

  /** Lightning from one of the gang to the next. */
  private showArc(from: number, to: number, race: Race): void {
    const next = race.rider(to)
    this.powers.arc(from, to)
    this.sparks.burst(spotOf(next, 1), next.v, 26)
    this.actor(to)?.hurt(sideOf(next.x - race.rider(from).x), 4)
    this.camera.shake(0.3)
  }

  /** Somebody who got in the way of the player's bike. */
  private showRam({ rider, side, hard }: Extract<RaceEvent, { type: 'rammed' }>, race: Race): void {
    const { v, h } = race.player
    const spot = this.contact(race, rider)
    // Spikes get them at the wheels.
    if (!hard) spot.h = h + 0.4
    this.sparks.clash(spot, v, side, hard ? 48 : 26, hard)
    this.actor(rider)?.hurt(side, hard ? 5.5 : 3.4)
    this.camera.shake(hard ? 0.6 : 0.3)
    if (!hard) return
    this.powers.slam()
    this.sparks.shockwave(spot, v, new THREE.Color(toneOf('ram')), 5)
    this.camera.punch(7)
  }

  /** The player rides on, and somebody made of light takes the fall. */
  private showSpared(side: Side, race: Race): void {
    const { player } = race
    const tone = new THREE.Color(toneOf('guard'))
    this.powers.spare(player, this.contextOf(player, race), side)
    this.player.blink(player.safe)
    this.sparks.collect(spotOf(player, 0.9), player.v, tone)
    this.sparks.shockwave(spotOf(player, 0.9), player.v, tone, 7)
    this.camera.shake(0.8)
    this.white.flash(0.35)
    this.hurt = Math.max(this.hurt, 0.3)
  }

  /** Traffic that the player rode straight through. */
  private showSmash({ vehicle, side }: Flung, { player }: Race): void {
    const spot = { s: vehicle.s - vehicle.halfLength, x: vehicle.x, h: 0.6 }
    this.sparks.explode(spot, player.v * 0.6, 0.5)
    this.sparks.clash(spot, player.v, side, 30, false)
    this.debris.burst({ ...spot, vs: player.v * 0.85, vx: side * 5, vh: 4, count: 20, size: 0.2, spread: 8, color: paintOf(vehicle) })
    this.camera.shake(0.7)
    this.camera.punch(7)
  }

  private showHit(event: Extract<RaceEvent, { type: 'hit' }>, race: Race): void {
    const { attacker, victim, side, heavy, counter, kind } = event
    const spot = this.contact(race, attacker === PLAYER_ID ? victim : attacker)
    const strong = heavy || counter
    const [, accent] = colorsOf(race, victim)
    if (attacker === PLAYER_ID) {
      this.powers.hit(victim)
      if (kind === 'kick' && race.powers.has('boots')) this.showBoot(spot, race)
    }
    this.sparks.clash(spot, race.player.v, side, strong ? 34 : 18, false)
    if (strong) this.sparks.shockwave(spot, race.player.v, new THREE.Color(counter ? '#8fe4ff' : '#ffd9a0'), 3)
    this.sparks.chips(spot, race.player.v, side, new THREE.Color(accent), strong ? 12 : 6)
    this.actor(victim)?.hurt(side, strong ? 5.2 : kind === 'kick' ? 4 : 2.8)
    this.camera.shake(strong ? 0.5 : 0.28)
    if (victim === PLAYER_ID) {
      this.hurt = Math.max(this.hurt, heavy ? 0.9 : 0.6)
      this.camera.shake(0.25)
    }
  }

  /** A kick with steel boots, which sends them flying. */
  private showBoot(spot: RoadSpot, { player }: Race): void {
    this.sparks.shockwave(spot, player.v, new THREE.Color(toneOf('boots')), 6)
    this.sparks.dust(spot, player.v, 1.3)
    this.camera.punch(7)
  }

  private showKnockout(event: Extract<RaceEvent, { type: 'knockout' }>, race: Race): void {
    const { side, cause, overEdge } = event
    const rival = race.rivals[event.rider - 1]
    const heavy = isHeavy(rival.body)
    this.actor(rival.id)?.crash(rival, heavy ? machineBlow(rival, side, cause, overEdge) : bikeBlow(rival, side, cause, overEdge))
    this.scatter(rival, rival.profile.colors, side, heavy ? 26 : cause === 'traffic' ? 16 : 10)
    this.sparks.burst(spotOf(rival, 0.8), rival.v, 40)
    this.sparks.shockwave(spotOf(rival, 1), rival.v, new THREE.Color('#ffc58a'), 5)
    if (heavy) this.sparks.explode(spotOf(rival, 0.6), rival.v * 0.9, WRECKING.boom)
    this.camera.shake(heavy ? 0.9 : 0.6)
  }

  /** Two of the gang running into each other. */
  private showCrunch(rider: Rider, other: Rider, side: Side): void {
    const spot = { s: (rider.s + other.s) / 2, x: rider.x + side * rider.body.halfWidth, h: 0.8 }
    this.sparks.clash(spot, rider.v, side, 40, false)
    this.sparks.burst(spot, rider.v, 40)
    this.sparks.shockwave(spot, rider.v, new THREE.Color('#ffd9a0'), 5)
    for (const { id } of [rider, other]) this.actor(id)?.hurt(id === rider.id ? (side === 1 ? -1 : 1) : side, 5)
    this.camera.shake(0.7)
  }

  private showTankBurst(rival: Rival, tank: number): void {
    const { s, side } = rival.tanks[tank]
    const spot = { s: rival.s + s, x: rival.x + side * rival.body.halfWidth, h: 0.7 }
    this.sparks.explode(spot, rival.v, 1.25)
    this.actor(rival.id)?.hurt(side === 1 ? -1 : 1, 6)
    this.debris.burst({ ...spot, vs: rival.v * 0.9, vx: side * 6, vh: 5, count: 12, size: 0.4, spread: 6, color: new THREE.Color(rival.profile.colors[1]) })
    this.camera.shake(0.8)
  }

  private showScrape(id: number, side: Side, force: number, race: Race): void {
    const rider = race.rider(id)
    this.sparks.scrape({ s: rider.s, x: side * (ROAD_HALF_WIDTH - 0.1), h: rider.h + 0.65 }, rider.v, side, clamp(force * 2.4, 8, 26))
    if (id === PLAYER_ID) this.camera.shake(clamp(force * 0.045, 0.1, 0.4))
  }

  private showLanding(id: number, force: number, race: Race): void {
    const rider = race.rider(id)
    this.actor(id)?.land(force)
    if (force < 3) return
    this.sparks.touchDown(rider, force)
    if (id === PLAYER_ID) this.camera.shake(clamp(force * 0.045, 0.1, 0.62))
  }

  private scatter(rider: Rider, [paint, accent]: readonly string[], side: Side, count: number): void {
    const common = { s: rider.s, x: rider.x, h: rider.h + 0.7, vs: rider.v * 0.8, vx: side * 3, vh: 3, spread: 5 }
    this.debris.burst({ ...common, count: Math.ceil(count * 0.6), size: 0.34, color: new THREE.Color(paint) })
    this.debris.burst({ ...common, count: Math.ceil(count * 0.4), size: 0.24, color: new THREE.Color(accent) })
  }

  /** A body, a bike or a car hitting the road during a crash. */
  private scuff({ spot, force, slide, metal, player }: Scuff): void {
    if (metal) {
      if (slide > 5 && Math.random() < 0.5) this.sparks.skid(spot, slide)
      return
    }
    if (force > 2.6) this.sparks.dust(spot, slide * 0.4, clamp(force * 0.12, 0.3, 1))
    if (force > 5 && player) this.camera.shake(0.18)
  }

  /** The point between two riders where a blow lands. */
  private contact(race: Race, id: number): RoadSpot {
    const rival = race.rider(id)
    const { player } = race
    if (isHeavy(rival.body)) return { s: player.s + 0.4, x: rival.x - Math.sign(rival.x - player.x) * rival.body.halfWidth, h: 1 }
    return { s: (rival.s + player.s) / 2 + 0.15, x: lerp(player.x, rival.x, 0.6), h: Math.max(rival.h, player.h) + 1.15 }
  }

  // --- Every frame --------------------------------------------------------

  /** `dt` is real time. The race has already moved on by `dt * race.pace`. */
  update(race: Race, input: RaceInput, dt: number): void {
    const raceDt = dt * race.pace
    this.stage.post.lens.watched += dt
    // In overdrive the player lives faster than everyone else.
    const own = raceDt * race.overdrive.quick
    this.time += raceDt
    this.watching = damp(this.watching, race.takedown ? 1 : 0, 9, dt)
    this.celebrating = race.goal.won ? this.celebrating + raceDt : 0
    this.gates.update(race)
    const { player } = race
    const eye = this.stage.camera.position
    this.effects.trails = 1 - 0.8 * this.watching
    this.glow.begin()
    this.flames.begin()
    this.ribbons.begin(eye)
    this.updatePlayer(race, input, own, dt)
    this.overdrive.update(this.player, player, race.overdrive, this.glow, this.sparks, dt, own)
    if (this.powers.update(race, { ...this.contextOf(player, race), blaze: this.overdrive.heat }, this.crew.player.boost, this.effects, raceDt, own)) this.box.feed()
    this.crew.update(race, (rival) => this.foeContext(rival, race), this.effects, eye, raceDt)
    const ghost = ghostOf(race)
    if (ghost) this.ghost.update(ghost, player, this.contextOf(ghost.rider, race), this.effects, eye, raceDt)
    this.aimHeadlight()
    this.traffic.update(race.traffic, eye, this.effects, this.time, raceDt)
    this.props.update(race, player.s, this.time, this.glow, 1 - this.watching)
    this.signs.update(race, this.glow, raceDt)
    this.debris.update(raceDt)
    // Fireworks are for races. Nobody on the way to the hospital has time for them.
    if (this.celebrating > 0 && race.goal.kind === 'race') this.celebrate(raceDt)

    this.moveCamera(race, dt)
    const { spot } = this.player
    this.stage.world.update(roadPoint(spot.s + 7, 0, 0, this.focus), this.stage.camera.position, spot.s, raceDt, mistAround(race))
    this.weather.update(spot.s, this.camera.travel, raceDt, this.ribbons)
    this.particles.update(raceDt, this.camera.travel)
    this.glow.end()
    this.flames.end()
    this.ribbons.end()
    this.focusLens(race, dt)
  }

  /** `dt` is how much of their own time the player lives through, and `realDt` how much goes by for whoever is watching. */
  private updatePlayer(race: Race, { brake, steer }: RaceInput, dt: number, realDt: number): void {
    const { player } = race
    const { actor } = this.crew.player
    const { spot } = actor
    actor.group.visible = true
    actor.setDistance(roadPoint(spot.s, spot.x, spot.h, POINT).distanceTo(this.stage.camera.position))
    this.crew.player.update(player, {
      boosting: player.state === 'ride' && (race.boosting || player.surge > 0 || race.overdrive.on),
      braking: brake,
      steer,
      guarding: false,
      // Rises out of the saddle and lifts the weapon. On the way to somebody, there is only time for a short one.
      cheer: smoothstep(0, 0.6, this.celebrating) * (arrives(race.goal) ? 1 - smoothstep(2.2, 3, this.celebrating) : 1),
      blaze: this.overdrive.heat,
      time: this.time,
      pace: race.pace * race.overdrive.quick,
    }, this.effects, dt)
    // On the start screen the heart is the only thing that still has its own time.
    if (race.still) this.box.update({ charge: 1, pulse: pulseNow() }, spot, this.glow, realDt)
    else if (race.goal.kind === 'delivery') this.box.update(race.goal, actor.crashed ? actor.wreckSpot : spot, this.glow, dt)
    if (race.goal.kind === 'outing') this.passenger?.update(actor.matrix, actor.pose.joints, this.time)
  }

  /** What somebody's own numbers say about how they ride. */
  private contextOf({ state, surge, v, vx }: Rider, { pace }: Race): RideContext {
    return {
      boosting: state === 'ride' && (surge > 0 || v > 72), braking: false, steer: clamp(vx / 8, -1, 1), guarding: false, cheer: 0, blaze: 0, time: this.time, pace,
    }
  }

  private foeContext(rival: Rival, race: Race): RideContext {
    const { state, s, profile, attack } = rival
    const near = Math.abs(s - race.player.s) < 9
    return { ...this.contextOf(rival, race), guarding: profile.guards && state === 'ride' && near && !isWindingUp(rival) && attack === null }
  }

  /** The player's headlight lights up whatever is ahead: rivals, trucks, signs. */
  private aimHeadlight(): void {
    const { matrix, crashed } = this.player
    const dark = darkness(0.8)
    POINT.copy(LAMP).applyMatrix4(matrix)
    air.uBeam.value.set(POINT.x, POINT.y, POINT.z, crashed ? 0 : dark * 1100)
    air.uBeamDir.value.set(0, -0.03, -1).transformDirection(matrix)
  }

  private moveCamera(race: Race, dt: number): void {
    const { camera } = this
    const { player } = race
    const racer = this.player
    if (camera.mode === 'chase' && player.state === 'down') camera.switchTo('wreck', false)
    else if (camera.mode === 'wreck' && player.state !== 'down') camera.switchTo('chase', true)
    else if (camera.landed) camera.switchTo('chase', false)
    camera.update({
      subject: { spot: racer.spot, speed: player.v, drift: player.vx, lean: racer.lean, boost: this.crew.player.boost, overdrive: this.overdrive.depth },
      fight: this.nearestFight(race),
      crash: this.crash(race),
      solids: [...race.traffic.vehicles, ...this.crew.solids],
    }, dt)
    this.warm(race, race.still ? FREEZES.waiting : isLost(race) ? FREEZES.lost : 0, dt)
  }

  /** While the game is paused the world stands still and is as cold as on the start screen. Only the heart goes on beating. */
  hold(race: Race, dt: number): void {
    this.stage.post.lens.watched += dt
    if (race.goal.kind === 'delivery') this.box.beat({ charge: race.goal.charge, pulse: pulseNow() }, dt)
    this.warm(race, FREEZES.waiting, dt)
  }

  /**
   * In a cold world only the heart, whatever it shines on, and the rider keep their colours. On the word go the others
   * come back. `freezes` is how many seconds the cold takes to come, and 0 when there is no reason for it.
   */
  private warm(race: Race, freezes: number, dt: number): void {
    const { camera: { close }, stage, stage: { camera, post: { lens } } } = this
    this.awake = freezes > 0 ? 0 : this.awake + dt
    lens.cold = Math.min(freezes > 0 ? lens.cold + dt / freezes : lens.cold, clamp01((THAW.seconds + THAW.fades - this.awake) / THAW.fades))
    if (lens.cold === 0) return
    const { heart, box } = layoutFor(camera.aspect)
    POINT.copy(HEART_AT).applyMatrix4(this.player.matrix)
    if (close > 0) stage.pin(POINT, heart.x / camera.aspect, heart.y, close)
    const seen = lerp(BOX_WIDTH / (POINT.distanceTo(camera.position) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))), box, close)
    const beats = this.box.group.visible && !isLost(race)
    const beat = freezes > 0 ? throb(pulseNow()) : 1
    const reach = [0, 1].map((i) => lerp(WARMS.far[i], WARMS.close[i], close))
    POINT.project(camera)
    lens.heart.set(POINT.x * 0.5 + 0.5, POINT.y * 0.5 + 0.5, beats ? seen * lerp(reach[0], reach[1], beat) : 0.001, THAW.reach * Math.min(1, this.awake / THAW.seconds) ** 1.5)
  }

  private crash({ takedown }: Race): Crash | null {
    const actor = takedown && this.actor(takedown.rival.id)
    return actor ? { takedown, rider: actor.spot, bike: actor.wreckSpot } : null
  }

  private nearestFight({ player, rivals }: Race): Scene['fight'] {
    let x = 0
    let power = 0
    for (const rival of rivals) {
      if (rival.state === 'down') continue
      const along = Math.max(0, Math.abs(rival.s - player.s) - extraLength(rival, player))
      const across = Math.max(0, Math.abs(rival.x - player.x) - extraWidth(rival, player))
      const near = clamp01(1.3 - along / 9) * clamp01(1.6 - across / 6)
      if (near <= power) continue
      power = near
      x = rival.x - player.x
    }
    return { x: clamp(x, -4, 4), power: clamp01(power) }
  }

  /** A white-out, like a camera going off in your face. */
  flash(): void {
    this.white.flash(1)
  }

  /** The rider's portrait for the poster. Take it just before an ordinary frame. */
  photograph(weapon: WeaponId): Photo {
    return takePortrait(this.stage, this.glow, this.crew.player, this.extras, weapon)
  }

  /** Fireworks for a win, always on the side the camera is facing. */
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
    this.white.update(dt)
    this.dazzle.update(dt, player.s)
    this.rush = damp(this.rush, 0, 1.8, dt)
    const speed = this.camera.travel.length()
    // The shutter stays open for a set time, so slow motion comes out crisp.
    air.uRush.value = Math.min(1.7, speed / 58)
    lens.rush = clamp01(clamp01((speed - 48) / 60) + this.rush * 0.5)
    lens.focus.copy(this.camera.focus)
    lens.hurt = this.hurt
    lens.flash = this.white.light
    const slow = race.phase === 'racing' ? 1 - race.pace * race.overdrive.quick : 0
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
    this.passenger?.dispose()
    for (const part of [this.crew, this.box, this.overdrive, this.ghost, this.weather, this.traffic, this.props, this.gates, this.signs, this.powers, this.particles, this.debris, this.flames, this.ribbons, this.glow]) part.dispose()
  }
}

const SPOT: RoadSpot = { s: 0, x: 0, h: 0 }
const POINT = new THREE.Vector3()

/** True for a ride that was won, and ends somewhere worth looking at. */
const arrives = ({ won, arrival }: Goal): boolean => won && arrival !== undefined
const isLost = ({ goal }: Race): boolean => goal.kind === 'delivery' && goal.lost

/** What the camera does once the ride is over. As long as the player rides on, it stays right behind them. */
const lastShot = (goal: Goal): CameraMode => (goal.ridesOn ? 'chase' : arrives(goal) ? 'arrive' : 'finish')

function spotOf(rider: Rider, lift: number): RoadSpot {
  return { s: rider.s, x: rider.x, h: rider.h + lift }
}

/** Where the end of someone's weapon is, if they are here and have one. */
const tipOf = (actor?: Actor): RoadSpot | null => (actor?.weaponTip ? roadSpot(actor.weaponTip, actor.spot.s, { s: 0, x: 0, h: 0 }) : null)

const colorsOf = ({ rivals }: Race, id: number): readonly string[] => (id === PLAYER_ID ? PLAYER_COLORS : rivals[id - 1].profile.colors)

function bikeBlow({ x }: Rival, side: Side, cause: KnockoutCause, overEdge: boolean): Blow {
  if (cause === 'gate') return FLATTENED
  const outward = Math.max(1, ROAD_HALF_WIDTH + 1.6 - Math.abs(x))
  return {
    side, overEdge,
    // Over the barrier needs enough height to clear it and enough push to get there.
    shove: overEdge ? clamp(outward * 1.5, 7, 13) : cause === 'traffic' ? 3.4 : 5.4,
    lift: overEdge ? 6.2 : cause === 'mine' || cause === 'barrel' ? 8 : cause === 'traffic' ? 6 : 4.4,
  }
}

/** Cars and trucks go straight through the barrier, or roll. Off a broken bridge they keep falling. */
function machineBlow({ vh }: Rival, side: Side, cause: KnockoutCause, overEdge: boolean): Blow {
  if (cause === 'gate') return FLATTENED
  if (cause === 'fall') return { side, overEdge: true, shove: 0, lift: vh }
  return { side, overEdge, shove: overEdge ? WRECKING.shove * 1.8 : WRECKING.shove, lift: WRECKING.lift }
}
