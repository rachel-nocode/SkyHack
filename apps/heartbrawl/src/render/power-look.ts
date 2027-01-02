import * as THREE from 'three'
import { toneOf } from '../power-icons'
import { throb } from '../sim/delivery'
import { damp, lerp } from '../sim/math'
import { isPulled, POWER_IDS, PULL, type PowerId } from '../sim/powers'
import { PLAYER_ID, type Race } from '../sim/race'
import type { Rider } from '../sim/rider'
import type { Effects } from './act'
import type { Blow, RideContext } from './actor'
import { EXHAUSTS } from './bike-model'
import { BowWave } from './bow-wave'
import { Echo } from './echo'
import type { GlowRibbons } from './glow-ribbons'
import { HEART_AT } from './heart-box'
import { Lightning } from './lightning'
import { SteelBoots, WheelTeeth } from './power-parts'
import { HOVERS } from './props'
import type { Racer } from './racer'
import { roadMatrix, roadPoint } from './ribbon'
import { reachOf, SwingArc } from './trails'

const TONES = Object.fromEntries(POWER_IDS.map((id) => [id, new THREE.Color(toneOf(id))])) as Record<PowerId, THREE.Color>
const EMBER = new THREE.Color('#ff7a1c')

/** Right after the gate the player glows in the colour of what they picked: how hard, and for how many seconds. */
const PICKED = { power: 1.6, seconds: 0.9 } as const
/** The light that makes an arm longer: this far past the weapon, while it rests and in a swing. Metres. */
const LONGER = { rest: 0.3, swing: 1.5 } as const
const SWEEPS = [0.5, 1, 1.5] as const
/** Seconds that lightning stays. */
const STRIKES = 0.34
/** Small sparks along the weapon: every so many seconds, for this long. */
const CRACKLE = { every: [0.25, 0.8], seconds: 0.09 } as const
/** Seconds that a spark takes to fly from whoever was hit to the heart, and how high it goes on the way, in metres. */
const FLIGHT = { seconds: 0.36, high: 1.3, tail: 0.45 } as const
/** The lines that pull something in run around the rider like the field of a magnet: this far across and up, in metres. */
const FIELD = [[-3.1, 0.2], [-1.7, 1.3], [1.7, 1.3], [3.1, 0.2]] as const
/** Seconds that somebody made of light keeps falling after a crash that did not count. */
const FALLS = 1.5
/** How they come off, and how many times as fast as the player they are, so that everybody gets to see it. */
const THROWN: Omit<Blow, 'side'> = { shove: 5, lift: 6.5, overEdge: false }
const AHEAD = 1.13
const STEPS = 12

/** Something on its way from one place to another. */
interface Strike {
  from: number
  to: number
  age: number
  bolts: readonly Lightning[]
}

interface Flight {
  from: number
  age: number
}

/** What the powers do to the picture. Each of them can be seen on the bike, or in what it does to others. */
export class PowerLook {
  readonly group = new THREE.Group()
  private readonly player: Racer
  private readonly teeth = new WheelTeeth(toneOf('spikes'))
  private readonly boots = new SteelBoots(toneOf('boots'))
  private readonly wave = new BowWave(TONES.ram)
  private readonly sweeps = SWEEPS.map((reach) => new SwingArc(TONES.arm, reach))
  private longer = 0
  private readonly strikes: Strike[] = []
  private readonly crackle = new Lightning()
  private untilCrackle = 0
  private readonly flights: Flight[] = []
  /** Takes the fall, for a crash that does not count. */
  private readonly double: Racer
  private readonly echo: Echo
  private falling = Infinity
  private picked: PowerId | null = null
  private sincePick = Infinity
  private slammed = 0
  /** Who was hit last. */
  private victim = PLAYER_ID

  /** `double` is somebody nobody sees, who can be thrown about in the player's place. Whoever made them lets go of them. */
  constructor(player: Racer, double: Racer) {
    this.player = player
    this.double = double
    this.echo = new Echo(double)
    player.mount(this.teeth.group)
    this.group.add(this.boots.group, this.wave.mesh, this.echo.group)
  }

  // --- Moments --------------------------------------------------------------

  pick(id: PowerId): void {
    this.picked = id
    this.sincePick = 0
  }

  hit(victim: number): void {
    this.victim = victim
  }

  arc(from: number, to: number): void {
    const bolts = () => [new Lightning(), new Lightning()]
    this.strikes.push({ from: PLAYER_ID, to: from, age: 0, bolts: bolts() }, { from, to, age: 0, bolts: bolts() })
  }

  /** The ram has hit something. */
  slam(): void {
    this.slammed = 1
  }

  /** A spark goes from whoever was hit last to the heart. */
  charge(): void {
    this.flights.push({ from: this.victim, age: 0 })
  }

  /** The crash happens to a double made of light, and the player rides on. */
  spare(rider: Rider, context: RideContext, side: Blow['side']): void {
    const { double } = this
    double.recover()
    // Long enough to end up in the same pose.
    double.update(rider, context, 0.5)
    double.crash({ ...rider, v: rider.v * AHEAD }, { ...THROWN, side })
    this.falling = 0
  }

  // --- Every frame ----------------------------------------------------------

  /** `boost` is how hard the nitro burns. `dt` is race time, and `own` is the player's. Returns true when something has just reached the heart. */
  update(race: Race, context: RideContext, boost: number, effects: Effects, dt: number, own: number): boolean {
    const { powers } = race
    const { player, teeth, boots } = this
    const { ribbons, flames, sparks } = effects
    const riding = !player.crashed
    this.glowUp(race, own)
    teeth.group.visible = powers.has('spikes')
    if (teeth.group.visible && riding) teeth.turn(race.player.v, own)
    boots.group.visible = powers.has('boots')
    if (boots.group.visible) boots.follow(player)
    this.slammed = Math.max(0, this.slammed - dt * 4)
    this.wave.show(player.matrix, powers.has('ram') && riding ? boost * (1 + this.slammed * 1.6) : 0)
    if (riding) {
      this.reach(race, context.blaze, ribbons, own)
      if (powers.has('wire')) this.spark(ribbons, own)
      if (powers.has('fuse')) {
        for (const nozzle of EXHAUSTS) flames.add(player.matrix, nozzle, (0.34 + 0.08 * Math.sin(context.time * 53)) * (1 - boost), 0.2, EMBER)
        sparks.sizzle(race.player, own)
      }
      if (powers.has('magnet')) this.pull(race, ribbons, context.time)
    }
    this.strike(race, effects, dt)
    this.fall(race, context, dt)
    return this.fly(race, ribbons, dt)
  }

  /** The light along the player's outline. */
  private glowUp({ powers, goal }: Race, dt: number): void {
    const { aura } = this.player
    aura.setRGB(0, 0, 0)
    this.sincePick += dt
    const left = 1 - this.sincePick / PICKED.seconds
    if (this.picked && left > 0) aura.copy(TONES[this.picked]).multiplyScalar(PICKED.power * left * left)
    // As long as there is a crash left that does not count, something keeps watch. It beats along with the heart.
    else if (powers.guarded) aura.copy(TONES.guard).multiplyScalar(0.15 + (goal.kind === 'delivery' ? 0.5 * throb(goal.pulse) : 0))
  }

  private reach({ powers, player: rider }: Race, blaze: number, ribbons: GlowRibbons, dt: number): void {
    const { player, sweeps } = this
    const { attack } = rider
    const kicks = attack?.kind === 'kick'
    if (powers.has('arm') || (powers.has('boots') && (kicks || attack === null))) {
      for (const sweep of sweeps) {
        sweep.follow(player, rider, dt)
        sweep.draw(ribbons, player.matrix, blaze)
      }
    }
    if (!powers.has('arm') || player.atEase) return
    const swinging = attack !== null && !kicks && attack.time < attack.move.windup + attack.move.active
    this.longer = damp(this.longer, swinging ? LONGER.swing : LONGER.rest, swinging ? 30 : 9, dt)
    const [near, middle, far] = POINTS
    const at = (share: number, out: THREE.Vector3) => reachOf(player, 'strike', 1, this.longer * share - 0.04, out)
    const power = lerp(0.9, 2.6, (this.longer - LONGER.rest) / (LONGER.swing - LONGER.rest))
    ribbons.strand([at(0, near), at(0.5, middle), at(1, far)], TONES.arm, (t) => 0.13 * (1 - t) + 0.02, (t) => power * (1 - t * 0.6))
  }

  /** The weapon is live, and now and then it shows. */
  private spark(ribbons: GlowRibbons, dt: number): void {
    const { weaponGrip, weaponTip } = this.player
    this.untilCrackle -= dt
    if (this.untilCrackle < -CRACKLE.seconds) this.untilCrackle = THREE.MathUtils.randFloat(...CRACKLE.every)
    if (this.untilCrackle < 0) this.crackle.draw(ribbons, weaponGrip, weaponTip, 2, TONES.wire, 0.07, 1.4, dt)
  }

  private strike(race: Race, { ribbons, glow }: Effects, dt: number): void {
    const { strikes } = this
    for (const strike of strikes) {
      strike.age += dt
      const left = 1 - strike.age / STRIKES
      if (left <= 0) continue
      const [from, to] = [this.place(race, strike.from, POINTS[0]), this.place(race, strike.to, POINTS[1])]
      strike.bolts.forEach((bolt, i) => bolt.draw(ribbons, from, to, 1 + i * 0.6, TONES.wire, i ? 0.08 : 0.2, (i ? 1.4 : 3.4) * Math.sqrt(left), dt))
      const { s, x } = race.rider(strike.to)
      glow.light('soft', s, x, 7, 9, TONES.wire, 0.9 * left)
    }
    while (strikes.length > 0 && strikes[0].age > STRIKES) strikes.shift()
  }

  /** The end of the player's weapon, or the middle of somebody else. */
  private place(race: Race, id: number, out: THREE.Vector3): THREE.Vector3 {
    if (id === PLAYER_ID) return out.copy(this.player.weaponTip)
    const { s, x, h } = race.rider(id)
    return roadPoint(s, x, h + 1, out)
  }

  private fly(race: Race, ribbons: GlowRibbons, dt: number): boolean {
    const { flights } = this
    let arrived = false
    for (const flight of flights) {
      const { s, x, h } = race.rider(flight.from)
      flight.age += dt
      const head = flight.age / FLIGHT.seconds
      arrived ||= head >= 1
      const from = roadPoint(s, x, h + 1.1, FROM)
      const to = TO.copy(HEART_AT).applyMatrix4(this.player.matrix)
      for (let i = 0; i < STEPS; i += 1) {
        const t = Math.min(1, Math.max(0, head - FLIGHT.tail * (1 - i / (STEPS - 1))))
        CURVE[i].lerpVectors(from, to, t * t * (3 - 2 * t))
        CURVE[i].y += FLIGHT.high * 4 * t * (1 - t)
      }
      ribbons.strand(CURVE, TONES.dynamo, (t) => 0.03 + 0.2 * t, (t) => 4 * t * t)
    }
    while (flights.length > 0 && flights[0].age > FLIGHT.seconds) flights.shift()
    return arrived
  }

  /** Lines of force to everything that is on its way. */
  private pull(race: Race, ribbons: GlowRibbons, time: number): void {
    const { player } = race
    for (const pickup of race.pickups) {
      if (!isPulled(player, pickup) || pickup.s < player.s) continue
      const away = pickup.s - player.s
      const near = Math.min(1, (PULL.ahead - away) / 8)
      for (const [across, up] of FIELD) {
        const side = Math.sign(across)
        LOOP.forEach((point, i) => {
          const u = i / (LOOP.length - 1)
          // Close to the camera every metre counts, so most of the points are there.
          const t = u * u
          const bulge = Math.sin(Math.PI * u) * Math.min(1, away / 12)
          roadPoint(player.s + away * t, lerp(player.x + side * 0.3, pickup.x, t) + across * bulge, lerp(player.h + 0.6, pickup.h + HOVERS, t) + up * bulge, point)
        })
        // What runs along them goes towards the bike.
        ribbons.strand(LOOP, TONES.magnet, (t) => 0.07 + 0.1 * t, (t) => near * (0.45 + 1.9 * Math.max(0, Math.sin(t * 10 + time * 24)) ** 2))
      }
    }
  }

  private fall(race: Race, context: RideContext, dt: number): void {
    const { double, echo } = this
    this.falling += dt
    const left = 1 - this.falling / FALLS
    if (left <= 0) {
      echo.group.visible = false
      return
    }
    double.update(race.player, context, dt)
    roadMatrix(double.spot.s, 0, 0, ROAD)
    echo.take(double, ROAD)
    echo.show(ROAD, TONE.copy(TONES.guard).multiplyScalar(2.6 * left))
  }

  /** Forgets the last ride. */
  clear(): void {
    this.strikes.length = 0
    this.flights.length = 0
    this.falling = Infinity
    this.sincePick = Infinity
    this.slammed = 0
    this.longer = 0
    this.player.aura.setRGB(0, 0, 0)
    this.echo.group.visible = false
  }

  dispose(): void {
    for (const part of [this.teeth, this.boots, this.wave, this.echo]) part.dispose()
  }
}

const POINTS = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
const CURVE = Array.from({ length: STEPS }, () => new THREE.Vector3())
const LOOP = Array.from({ length: 24 }, () => new THREE.Vector3())
const FROM = new THREE.Vector3()
const TO = new THREE.Vector3()
const ROAD = new THREE.Matrix4()
const TONE = new THREE.Color()
