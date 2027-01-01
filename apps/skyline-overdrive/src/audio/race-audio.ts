import { areaAfter } from '../sim/areas'
import { isHeavy, type RideId } from '../sim/bodies'
import type { PickupKind, RaceEvent } from '../sim/events'
import { clamp, clamp01, damp, lerp } from '../sim/math'
import { isPulled } from '../sim/powers'
import { PLAYER_ID, type Race, type RaceInput } from '../sim/race'
import { extraLength, isWindingUp, type Rider } from '../sim/rider'
import type { Rival } from '../sim/rival'
import { isBoss, type Fighter } from '../sim/roster'
import { presence, type Span, type Track } from '../sim/track'
import { Ambience } from './ambience'
import type { Bank, SoundName } from './bank'
import type { EngineKind, EngineSet } from './engine-loops'
import { Gearbox, PlayerEngine, RivalEngine } from './engine-voice'
import { Mixer, type PlayOptions } from './mixer'
import { SONG, type SectionId } from './song'
import { BAR_SECONDS, Soundtrack } from './soundtrack'

const PICKUP_SOUND: Record<PickupKind, SoundName> = {
  hammer: 'pickWeapon', chain: 'pickWeapon', repair: 'pickRepair', nitro: 'pickNitro', cell: 'pickCell',
}
const ENGINES: Record<RideId, EngineKind> = { bike: 'four', car: 'eight', hauler: 'diesel', rig: 'diesel' }
const EARS = 3
const LOW_HEALTH = 30
/** Seconds before the end of a takedown that the camera starts to race back. */
const RUSH_BACK = 0.5
const OVERDRIVE_BARS = SONG.overdrive.chords.length

/** Listens to a race and plays what it hears. Like the picture, it never changes the race. */
export class RaceAudio {
  readonly mixer: Mixer
  readonly music: Soundtrack
  private readonly bank: Bank
  private readonly gearbox = new Gearbox()
  private readonly engine: PlayerEngine
  private readonly rivals: RivalEngine[]
  private readonly ambience: Ambience
  private readonly lastPlayed = new Map<SoundName, number>()
  private readonly behind = new Set<number>()
  /** What a magnet has already got hold of. */
  private readonly pulled = new Set<number>()
  private storm = 0
  private boost = 0
  private airborne = 0
  private lastSpeed = 0
  private revs = 0
  private world = 0
  /** How fast time goes by for the player. */
  private pace = 1
  private nextBeep = 0
  private nextHeartbeat = 0
  private bossMet = false
  private rushing = false
  /** False before a race, after it, and during a pause. */
  private racing = false

  constructor(ctx: BaseAudioContext, bank: Bank, engines: EngineSet) {
    this.bank = bank
    this.mixer = new Mixer(ctx)
    this.music = new Soundtrack(this.mixer, bank)
    this.engine = new PlayerEngine(this.mixer, engines)
    this.rivals = Array.from({ length: EARS }, () => new RivalEngine(this.mixer, engines))
    this.ambience = new Ambience(this.mixer)
  }

  play(name: SoundName, options: PlayOptions = {}): void {
    this.mixer.play(this.bank[name], options)
  }

  /** Clears whatever the last race left behind. An engine that never stopped keeps running. */
  reset({ flyingStart }: Race): void {
    this.behind.clear()
    this.pulled.clear()
    this.bossMet = false
    if (flyingStart) return
    this.gearbox.reset()
    this.lastSpeed = 0
  }

  // --- Events -------------------------------------------------------------

  handle(event: RaceEvent, race: Race): void {
    const { music, mixer } = this
    switch (event.type) {
      case 'count':
        this.revs = 1
        this.play('count', { rate: 1, space: 0.1 })
        break
      case 'go':
        // Straight out of the mist, the band already knows what comes next.
        if (race.flyingStart) this.play('rushBack')
        else {
          this.play('go', { space: 0.15 })
          music.cut(race.track.stretchAt(race.player.s).id)
        }
        break
      case 'stretch':
        if (race.time > 1) this.play('stretch', { gain: 0.8, space: 0.25 })
        break
      case 'tell':
        this.play(event.kind === 'ram' ? chargeSound(race.rivals[event.rider - 1]) : 'warning', { ...this.from(race, event.rider), gain: 0.85 })
        break
      case 'swing':
        this.swing(event, race)
        break
      case 'hit':
        this.hit(event, race)
        break
      case 'blocked':
        this.play('blocked', { ...this.from(race, event.rider), gain: 0.9, rate: vary(0.05), space: 0.12 })
        break
      case 'knockout':
        this.play('knockout', { ...this.from(race, event.rider), gain: 1, space: 0.25 })
        if (isHeavy(race.rider(event.rider).body)) this.play('explosion', { ...this.from(race, event.rider), gain: 1, rate: 0.86, delay: 0.05, space: 0.3 })
        if (race.phase === 'racing' && !race.overdrive.on) this.play('slowdown', { gain: 0.8 })
        if (event.cause === 'traffic') this.play('skid', { ...this.from(race, event.rider), gain: 0.8, delay: 0.1, space: 0.2 })
        mixer.duck(0.75, 0.45)
        break
      case 'wreck':
        this.play('crash', { space: 0.2 })
        this.play('slowdown')
        mixer.duck(1, 1.1)
        break
      case 'respawn':
        this.play('respawn')
        break
      case 'scrape':
        this.spaced('scrape', 0.12, { ...this.from(race, event.rider), pan: event.side * 0.6, gain: clamp(event.force * 0.09, 0.25, 0.9) * this.near(race, event.rider), rate: vary(0.12) })
        break
      case 'bump':
        this.spaced('bump', 0.15, { pan: -event.side * 0.4, rate: vary(0.08) })
        this.honk(-event.side * 0.5, 0.35)
        break
      case 'nearMiss':
        this.spaced('nearMiss', 0.15, { rate: vary(0.1), space: 0.08 })
        this.honk(Math.random() < 0.5 ? -0.5 : 0.5, 0.2)
        break
      case 'leap':
        this.play('leap')
        mixer.duck(0.5, 0.9)
        break
      case 'land':
        this.land(event.rider, event.force, race)
        break
      case 'pad':
        this.play('pad')
        break
      case 'boost':
        this.play('ignite')
        break
      case 'empty':
        this.play('empty')
        break
      case 'pickup':
        this.play(PICKUP_SOUND[event.kind], { space: 0.1 })
        break
      case 'weaponBroke':
        this.play('snap')
        break
      case 'mineDropped':
        this.play('mineDrop', { ...this.from(race, event.rider), gain: 0.7 })
        break
      case 'blast': {
        const { player } = race
        this.play('explosion', { pan: sideways(event.x - player.x), gain: event.hitPlayer ? 1 : 0.8, space: 0.3 })
        mixer.duck(event.hitPlayer ? 0.8 : 0.4, 0.4)
        break
      }
      case 'leaderEnraged':
        this.play('enraged', { ...this.from(race, event.rider), space: 0.3 })
        mixer.duck(0.7, 0.8)
        break
      case 'overdriveReady':
        this.play('overdriveReady', { space: 0.2 })
        break
      case 'overdrive':
        this.turnOverdrive(event, race)
        break
      case 'smashed':
        this.play('smash', { pan: event.side * 0.3, rate: vary(0.08), space: 0.25 })
        mixer.duck(0.4, 0.14)
        break
      case 'barrelRolled':
        this.play('barrelRoll', { ...this.from(race, event.rider), gain: 0.8, rate: vary(0.08) })
        break
      case 'batted':
        this.play('bat', { pan: event.side * 0.25, rate: vary(0.06), space: 0.2 })
        break
      case 'crunch':
        this.play('crunch', { ...this.from(race, event.rider), rate: vary(0.06), space: 0.2 })
        mixer.duck(0.6, 0.3)
        break
      case 'tankBurst':
        this.play('explosion', { ...this.from(race, event.rider), rate: 1.12, space: 0.3 })
        this.play('tankBurst', { ...this.from(race, event.rider), delay: 0.04, space: 0.2 })
        mixer.duck(0.8, 0.6)
        break
      case 'wave':
        this.play('waveIn', { gain: 0.8, space: 0.25 })
        break
      case 'waveCleared':
        this.play('waveClear', { gain: 0.8, delay: 0.5, space: 0.2 })
        break
      case 'charge':
        // Cells have a sound of their own, and a wreck needs a moment to itself first.
        if (event.from === 'dynamo') this.spaced('dynamo', 0.25, { delay: 0.3, rate: vary(0.05) })
        else if (event.from !== 'cell') this.play('charge', { delay: 0.35 })
        break
      case 'offer':
        this.play('signsOn', { space: 0.3 })
        break
      case 'power':
        this.play('powerOn', { space: 0.25 })
        mixer.duck(0.7, 0.5)
        break
      case 'arc':
        this.play('arc', { ...this.from(race, event.to), delay: 0.03, rate: vary(0.08), space: 0.15 })
        break
      case 'rammed':
        this.play(event.hard ? 'ram' : 'spikes', { ...this.from(race, event.rider), rate: vary(0.06), space: 0.15 })
        mixer.duck(event.hard ? 0.6 : 0.3, 0.2)
        break
      case 'spared':
        this.play('spared', { space: 0.25 })
        mixer.duck(0.9, 0.8)
        break
      case 'chargeLow':
        this.play('chargeLow')
        break
      case 'beat':
        this.beat(race)
        break
      case 'gateShut':
        this.play('gateSlam', { space: 0.35 })
        mixer.duck(0.9, 0.8)
        break
      case 'place':
        if (race.time > 2) this.play(event.gained ? 'placeUp' : 'placeDown', { gain: 0.8 })
        break
      case 'ghost':
        this.play(event.ahead ? 'placeUp' : 'placeDown', { gain: 0.9, rate: 1.2, space: 0.35 })
        break
      case 'finish':
        if (race.goal.lost) {
          music.cut('lost', false)
          this.play('powerDown', { space: 0.2 })
        } else {
          music.cut('finish')
          // With a new power, the gate has already had its say.
          if (!hasPicked(race)) this.play('go', { rate: 1, space: 0.3 })
          this.leadOn(race)
        }
        break
    }
  }

  /** Two bars to celebrate, and then the song of the next area. By that time the player is riding into it. */
  private leadOn({ goal }: Race): void {
    const next = goal.kind === 'delivery' ? areaAfter(goal.area) : undefined
    if (next) this.music.cue(next.course.stretches[0].id)
  }

  /** The heart in the box. Easy to forget while the battery is full, and hard to ignore when it is not. */
  private beat({ goal }: Race): void {
    if (goal.kind === 'delivery') this.play('heartbeat', { gain: lerp(1.1, 0.22, goal.charge) * this.world })
  }

  private turnOverdrive(event: Extract<RaceEvent, { type: 'overdrive' }>, race: Race): void {
    const { music } = this
    if (event.on) {
      this.play(event.blast ? 'overdriveOn' : 'overdriveAgain', { space: 0.25 })
      this.burn(race, true)
    } else if (race.phase === 'racing') {
      this.play(event.left > 0 ? 'overdriveSaved' : 'overdriveOff', { space: 0.2 })
      // The band has already moved on by itself, unless it was cut short.
      if (music.playing === 'overdrive') music.cut(this.part(race))
    }
  }

  /** Overdrive has a few bars of the song to itself. Whatever is left of it gets the last ones, so that both end together. */
  private burn({ overdrive: { meter } }: Race, hard: boolean): void {
    this.music.cut('overdrive', hard, (1 - meter) * OVERDRIVE_BARS)
  }

  private swing(event: Extract<RaceEvent, { type: 'swing' }>, race: Race): void {
    const { rider, kind, weapon, side } = event
    const own = rider === PLAYER_ID
    const name: SoundName = kind === 'kick' ? 'swingKick' : weapon === 'chain' ? 'swingChain' : weapon === 'hammer' || kind === 'ram' ? 'swingHeavy' : 'swingLight'
    const place = own ? { pan: side * 0.25 } : this.from(race, rider)
    if (own && race.powers.has('arm')) this.play('swingReach', { ...place, rate: vary(0.08) })
    this.play(name, { ...place, gain: this.near(race, rider) * 0.9, rate: vary(0.1) })
  }

  private hit({ attacker, victim, kind, heavy, counter }: Extract<RaceEvent, { type: 'hit' }>, race: Race): void {
    const { powers, overdrive } = race
    const own = attacker === PLAYER_ID
    const other = own ? victim : attacker
    const name: SoundName = kind === 'kick' ? (own && powers.has('boots') ? 'hitBoots' : 'hitKick') : counter ? 'hitCounter' : heavy ? 'hitHeavy' : 'hitLight'
    this.play(name, { ...this.from(race, other), gain: 1, rate: vary(0.07), space: heavy || counter ? 0.12 : 0.04 })
    if (victim === PLAYER_ID) this.play('hitKick', { gain: 0.6, rate: 0.7 })
    if (own && powers.has('fuse') && !overdrive.on) this.spaced('fuse', 0.3, { delay: 0.05, rate: vary(0.08) })
    if (heavy || counter) this.mixer.duck(0.5, 0.14)
  }

  /** Only every now and then. A horn after every close call turns the road into a comedy. */
  private honk(pan: number, delay: number): void {
    if (Math.random() < 0.35) this.spaced('horn', 7, { pan, delay, gain: 0.8, rate: vary(0.1) })
  }

  private land(id: number, force: number, race: Race): void {
    const gain = this.near(race, id) * clamp(force * 0.1, 0.25, 1)
    this.play(force > 7 ? 'landHeavy' : 'landLight', { ...this.from(race, id), gain, rate: vary(0.05) })
  }

  /** Thunder arrives late, because sound is slow. */
  thunder(distance: number): void {
    const near = distance < 120
    this.play(near ? 'thunderNear' : 'thunderFar', {
      gain: near ? 0.9 : clamp(150 / distance, 0.3, 0.8), delay: Math.min(1.6, distance / 343), pan: Math.random() - 0.5, rate: vary(0.1),
    })
  }

  // --- Every frame --------------------------------------------------------

  /** `volume` fades the whole world, for menus and the title screen. */
  update(race: Race, input: RaceInput, volume: number, dt: number): void {
    const { mixer, music } = this
    this.world = damp(this.world, volume, 6, dt)
    this.pace = race.phase === 'finished' ? 1 : race.pace * race.overdrive.quick
    mixer.setPace(race.phase === 'finished' ? 1 : race.pace, this.pace)
    mixer.setTunnel(presence(race.track.course.halls, race.player.s, 9))
    this.driveEngine(race, input, dt)
    this.hearRivals(race)
    this.hearRoad(race, dt)
    const racing = volume > 0.5 && race.phase === 'racing'
    if (racing) {
      this.warn(race)
      this.hearMagnet(race)
    }
    // The band plays on during a pause, but the fire waits.
    if (racing && !this.racing && race.overdrive.on) this.burn(race, false)
    this.racing = racing
    const rushing = race.takedown !== null && race.takedown.left < RUSH_BACK
    if (racing && rushing && !this.rushing) this.play('rushBack')
    this.rushing = rushing
    music.update({ fight: racing ? this.fight(race) : 0, boost: racing ? this.boost : 0 })
    if (racing) this.arrange(race)
  }

  private driveEngine(race: Race, input: RaceInput, dt: number): void {
    const { player } = race
    const { gearbox } = this
    const burning = race.boosting || race.overdrive.on
    if (race.phase === 'grid') {
      this.revs = damp(this.revs, 0, 3.4, dt)
      gearbox.rev(this.revs > 0.35 ? 0.85 : 0, dt)
    } else {
      const gaining = (player.v - this.lastSpeed) / Math.max(dt, 1 / 240)
      const push = burning ? 1 : input.brake || player.state === 'down' ? 0 : clamp01(0.52 + gaining * 0.035)
      gearbox.update(player.v * (player.airborne ? 1.12 : 1), push, dt)
      if (this.boost > 0.6 && !burning && race.phase === 'racing') this.spaced('backfire', 1.2, { gain: 0.6 })
    }
    this.lastSpeed = player.v
    this.boost = damp(this.boost, burning ? 1 : 0, burning ? 12 : 8, dt)
    const alive = player.state === 'down' ? 0.25 : 1
    this.engine.update(gearbox, this.world * alive, this.pace)
  }

  private hearRivals(race: Race): void {
    const { player } = race
    const heard = race.rivals
      .filter((rival) => rival.state !== 'down' && Math.abs(rival.s - player.s) < 45)
      .sort((a, b) => Math.abs(a.s - player.s) - Math.abs(b.s - player.s))
      .slice(0, EARS)
    // Everyone keeps the voice they already have, so engines never swap mid-note.
    const free = this.rivals.filter((voice) => !heard.some((rival) => rival.id === voice.owner))
    for (const rival of heard) {
      let voice = this.rivals.find(({ owner }) => owner === rival.id)
      if (!voice) {
        voice = free.pop()
        if (!voice) continue
        voice.owner = rival.id
      }
      const ds = rival.s - player.s
      const closing = -Math.sign(ds) * (rival.v - player.v)
      const along = Math.max(0, Math.abs(ds) - extraLength(rival, player))
      voice.update(engineOf(rival.profile), rival.v, closing, rival.x - player.x, Math.hypot(along, rival.x - player.x), this.world * 0.62, race.pace)
    }
    for (const voice of free) {
      voice.owner = -1
      voice.silence()
    }
  }

  private hearRoad(race: Race, dt: number): void {
    const { player } = race
    this.storm = damp(this.storm, presence(rainOn(race.track), player.s, 110), 3, dt)
    this.airborne = damp(this.airborne, player.airborne ? 1 : 0, 14, dt)
    this.ambience.update({ speed: player.v, airborne: this.airborne, storm: this.storm, boost: this.boost, volume: this.world }, dt)
    this.hearTraffic(race)
  }

  /** Every car the player passes goes by with a rush of air. */
  private hearTraffic(race: Race): void {
    const { player } = race
    const { vehicles } = race.traffic
    for (const { id, s, x, v, halfWidth } of vehicles) {
      if (s > player.s || this.behind.has(id)) continue
      this.behind.add(id)
      const space = Math.abs(x - player.x) - halfWidth
      if (space > 7 || player.v - v < 8) continue
      this.play('passBy', { pan: sideways(x - player.x), gain: this.world * clamp(1.1 - space * 0.13, 0.2, 1), rate: vary(0.12) * (halfWidth > 1.1 ? 0.8 : 1.05) })
    }
    if (this.behind.size > 200) this.behind.clear()
  }

  /** Warnings that keep repeating: a mine or a barrel ahead, and a heartbeat when one more hit is fatal. */
  private warn(race: Race): void {
    const { player } = race
    const { now } = this.mixer
    const { mines, barrels } = race.hazards
    const threat = [...mines, ...barrels.filter(({ batted }) => !batted)]
      .filter(({ s, x }) => s > player.s && s - player.s < 75 && Math.abs(x - player.x) < 3.2)[0]
    if (threat && now > this.nextBeep) {
      this.play('mineBeep', { pan: sideways(threat.x - player.x) })
      this.nextBeep = now + clamp((threat.s - player.s) / 260, 0.07, 0.3)
    }
    // On a delivery there is another heart to listen to.
    if (race.goal.kind === 'race' && player.health < LOW_HEALTH && player.state !== 'down' && now > this.nextHeartbeat) {
      this.play('heartbeat', { gain: 0.9 })
      this.nextHeartbeat = now + 0.62 + player.health * 0.008
    }
  }

  /** Whatever starts to fly to the player. Its own sound comes when it gets there. */
  private hearMagnet({ player, pickups, powers }: Race): void {
    if (!powers.has('magnet')) return
    for (const pickup of pickups) {
      if (this.pulled.has(pickup.id) || !isPulled(player, pickup)) continue
      this.pulled.add(pickup.id)
      this.spaced('magnet', 0.5, { pan: sideways(pickup.x - player.x) })
    }
  }

  /** The part of the song that will fit, this many seconds from now. */
  private part({ player, rivals, track, pace }: Race, seconds = 0): SectionId {
    const fighting = this.bossMet && rivals.some(({ profile, state }) => isBoss(profile) && state !== 'down')
    return fighting ? 'boss' : track.stretchAt(player.s + player.v * pace * seconds).id
  }

  /** Picks the part of the song that fits what is coming. */
  private arrange(race: Race): void {
    const { rivals, overdrive } = race
    if (overdrive.on) {
      // Called while there is a whole bar to come, which leads into whatever is next, right on time. With less than that, it ends with a cut.
      const bars = overdrive.meter * OVERDRIVE_BARS
      if (bars < 2 && bars > 1.2) this.music.cue(this.part(race, bars * BAR_SECONDS))
      return
    }
    const boss = rivals.find(({ profile }) => isBoss(profile))
    if (boss && !this.bossMet && boss.mode === 'fight') {
      this.bossMet = true
      this.music.cue('boss')
    }
    if (boss && this.bossMet) {
      if (boss.state === 'down' && this.music.playing === 'boss' && boss.stateTime > 0.35) this.music.cut(this.part(race))
      return
    }
    // The change takes one bar to lead in, so it is called a bar and a half early.
    this.music.cue(this.part(race, BAR_SECONDS * 1.5))
  }

  private fight(race: Race): number {
    const { player } = race
    let most = 0
    for (const rival of race.rivals) {
      if (rival.state === 'down') continue
      const near = clamp01(1.5 - Math.abs(rival.s - player.s) / 9)
      most = Math.max(most, near * (isWindingUp(rival) ? 1 : 0.85))
    }
    return most
  }

  // --- Where sounds come from ----------------------------------------------

  private from(race: Race, id: number): { pan: number } {
    return { pan: id === PLAYER_ID ? 0 : sideways(race.rider(id).x - race.player.x) }
  }

  private near(race: Race, id: number): number {
    const rider: Rider = race.rider(id)
    return 1 / (1 + (Math.abs(rider.s - race.player.s) / 12) ** 2)
  }

  /** Plays a sound, unless the same one played a moment ago. */
  private spaced(name: SoundName, gap: number, options: PlayOptions): void {
    const { now } = this.mixer
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < gap) return
    this.lastPlayed.set(name, now)
    this.play(name, options)
  }
}

const hasPicked = ({ goal }: Race): boolean => goal.kind === 'delivery' && goal.picked !== null

const engineOf = ({ style, ride = 'bike' }: Fighter): EngineKind => (style === 'rammer' ? 'twin' : ENGINES[ride])

/** What somebody sounds like when they are about to throw their weight around. */
function chargeSound({ body, profile }: Rival): SoundName {
  if (!isHeavy(body)) return 'ramWarning'
  return profile.style === 'crusher' ? 'carWarning' : 'truckHorn'
}

/** Where it rains: all the way through Thunderhead, starting a little late when there is a dry road before it. */
function rainOn({ course: { stretches }, start, end }: Track): Span[] {
  return stretches.flatMap(({ id, from }, i) => (id === 'thunderhead'
    ? [{ from: i === 0 ? start - 500 : from + 160, to: i + 1 < stretches.length ? stretches[i + 1].from + 80 : end + 500 }]
    : []))
}

const sideways = (dx: number) => clamp(dx / 4, -0.8, 0.8)
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount
