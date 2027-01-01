import type { Sound } from '../audio/sound'
import { bringFor, type Art } from '../render/art'
import { swallowed } from '../render/mist'
import type { Photo } from '../render/photo'
import type { Quality } from '../render/quality'
import { Show } from '../render/show'
import { Stage } from '../render/stage'
import { AREAS } from '../sim/areas'
import type { DeliveryStats } from '../sim/delivery'
import type { RaceEvent } from '../sim/events'
import { clamp01 } from '../sim/math'
import { ghostOf, quickRace, type RaceStats } from '../sim/quick-race'
import { MPH, NEUTRAL_INPUT, PLAYER_ID, Race, type RaceInput } from '../sim/race'
import { Attract } from './attract'
import { BoothLink } from './booth'
import { Controls, type Device, type MenuKey, type SystemKey } from './controls'
import { DARE, firstRoad } from './dare'
import { Epilogue } from './epilogue'
import type { Film } from './film'
import { FramePacer } from './frame-pacer'
import { afterLoss, afterWin, isLast, loadJourney, pointsBefore, rideTo, saveJourney, type Journey } from './journey'
import { newRace } from './new-race'
import { Radio } from './radio'
import { addScore, champion, loadPreferences, savePreferences } from './scores'
import { Signal } from './signal'
import { STORY } from './story'
import { Title } from './title'

/** 'cover' hides a road that is still being laid, 'passage' is the mist between two areas, and 'report' is how a lost ride went. */
export type Screen = 'title' | 'cover' | 'race' | 'passage' | 'results' | 'report' | 'ending'

export interface GameState {
  screen: Screen
  paused: boolean
  muted: boolean
  device: Device
  /** False while a road is being laid. Until then there is nothing worth seeing behind the menus. */
  ready: boolean
  /** The finished quick race. */
  stats: RaceStats | null
  /** The rider at the finish line, for the poster. Arrives just after the results do. */
  photo: Photo | null
  journey: Journey
  /** Which area of the story the road belongs to. Null on the quick race. */
  area: number | null
  /** True when a road could not be laid, because part of it never arrived. */
  stuck: boolean
  /** True while the start screen shows what a ride is like, because nobody is there. */
  reel: boolean
  report: DeliveryStats | null
}

/** A slow frame never lets the race jump further than this. */
const LONGEST_STEP = 1 / 18
/** Seconds from the finish to the menus. */
const RESULTS_AFTER = { race: 3.6, delivery: 2.8, outing: Infinity } as const
/** How long these stay up, even if the road is ready sooner: a cover until its one sentence has been read, and the mist until the band is about to break into the next song. */
const STAYS = { cover: 1.7, passage: 1.3 } as const
/** How long the mist takes to close. After that nobody can see one road being swapped for another. */
const MIST_CLOSES = 0.5
/** How long the winner has the screen before the reel takes over behind the results, and how long the start screen waits for a touch before it plays there. */
const REEL_AFTER = { results: 13, title: 14 } as const
/** A tap has this long to land on something before the start screen changes under it. */
const TAP_LANDS = 0.4
/** Seconds without a touch before a screen gives way to the next person, and once there is a poster to share. */
const PATIENCE: Partial<Record<Screen, number>> = { results: 45, report: 120, ending: 150 }
const SHARING_LIMIT = 150
/** At home a pause may last all night. With a crowd's screen next to it, this is a booth, and the next person is waiting. */
const PAUSE_LIMIT = 90
/** The crowd's screen says every second that it is there. Without a word for this many seconds, it is not. */
const CROWD_GONE = 5
const BOOTH_EVERY = 0.2
/** Slower than this, a bike has as good as stopped. */
const STANDING = 2
/** How far the picture slides over to make room for the menus: sideways on wide screens, up on tall ones. */
const MENU_ROOM = { right: 0.17, up: 0.075 }
/** How loud the world is behind each screen. */
const VOLUME: Partial<Record<Screen, number>> = { race: 1, passage: 0.4, results: 0.3, report: 0.3 }

/** Nothing left over from the ride before. */
const FRESH = { paused: false, report: null, stats: null, photo: null, reel: false } satisfies Partial<GameState>

/** Lets the browser draw what is on the page between heavy jobs. */
export const breathe = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)))

/**
 * Runs one arcade machine: the start screen with the game playing itself, the story, the quick race,
 * and back again. Knows nothing about how the menus look.
 */
export class Game {
  readonly controls = new Controls()
  readonly pacer = new FramePacer()
  readonly booth = new BoothLink()
  readonly radio = new Radio()
  /** Everything that happens in a real race. Quiet while the reel plays. */
  readonly events = new Signal<RaceEvent>()
  /** After every frame, with the seconds it covered. */
  readonly frames = new Signal<number>()
  readonly changes = new Signal<GameState>()
  readonly menu = new Signal<MenuKey>()
  readonly stage: Stage
  readonly show: Show
  readonly sound: Sound
  private readonly art: Art
  race = new Race(1)
  state: GameState

  private readonly reel = new Attract()
  private readonly title = new Title((area) => rideTo(this.state.journey, area))
  /** What plays behind the menus, whenever nobody is riding. */
  private film: Film = this.reel
  private live = false
  /** True once the mist between two areas hides everything. */
  private closed = false
  private request = 0
  private last = 0
  private sinceFinish = 0
  private photoDue = false
  private idle = 0
  private patience = Infinity
  private sinceBooth = 0
  /** Seconds since the crowd's screen last said that it is there. */
  private sinceCrowd = Infinity
  /** When this screen came up, on the page's own clock. */
  private openedAt = 0
  /** Roads are laid one at a time. Only the last one asked for gets used. */
  private laying: Promise<unknown> = Promise.resolve()
  private turn = 0

  constructor(canvas: HTMLCanvasElement, quality: Quality, art: Art, sound: Sound) {
    this.sound = sound
    this.art = art
    const { muted } = loadPreferences()
    this.state = {
      screen: 'title', paused: false, muted, device: this.controls.device, ready: false, stats: null, photo: null,
      journey: loadJourney(), area: firstRoad(), report: null, stuck: false, reel: false,
    }
    sound.setMuted(muted)
    this.stage = new Stage(canvas, quality, art)
    this.show = new Show(this.stage, quality, art)
    this.show.weather.onStrike = (distance) => this.live && sound.thunder(distance)
    this.show.onFirework = (distance) => this.live && sound.play('firework', Math.min(1, 34 / distance))
    this.radio.changes.listen((line) => this.live && sound.play(line ? 'radioOn' : 'radioOff'))
    this.booth.listen((message) => {
      if (message.type === 'cheer') this.controls.hear(message.loudness)
      if (message.type === 'watching') this.sinceCrowd = 0
    })
    this.controls.onDevice = (device) => this.change({ device })
    this.controls.onMenu = (key) => this.pressed(key)
    this.controls.onTouch = () => {
      this.idle = 0
      sound.unlock()
    }
    window.addEventListener('resize', this.fit)
    document.addEventListener('visibilitychange', this.sleep)
    // Phones can take the graphics away from a page in the background. Starting fresh is the only cure.
    canvas.addEventListener('webglcontextrestored', () => window.location.reload())
    this.fit()
  }

  // --- What the menus can ask for ------------------------------------------

  /**
   * Off through an area of the story, or into the quick race when that is null. A ride that is held still on the start
   * screen simply goes on. With the road already there the player is on the bike at once. Otherwise a cover goes up,
   * and leaves by itself.
   */
  async ride(area: number | null): Promise<void> {
    this.sound.play(this.state.screen === 'title' ? 'tear' : 'uiConfirm')
    if (area !== null && area === this.state.area && this.waiting) {
      this.setOff(area)
      return
    }
    const race = newRace(area === null ? quickRace(DARE ?? champion()) : rideTo(this.state.journey, area))
    if (!this.stage.world.holds(race.track)) this.cover(area)
    if ((await this.lay(race)) && this.state.screen !== 'cover') this.setOff(area)
  }

  /** The same ride once more. */
  again(): Promise<void> {
    return this.ride(this.state.area)
  }

  /** Nobody has to wait for a cover that has been read. */
  hurry(): void {
    if (this.state.screen === 'cover') this.openedAt = -Infinity
  }

  /** Works for as long as there is a way ahead, and in the cloud between two areas too. */
  pause(paused: boolean): void {
    const { race, state } = this
    const over = race.phase === 'finished' && !race.riding
    if (!this.underway || over || paused === state.paused) return
    this.sound.play(paused ? 'uiBack' : 'uiConfirm')
    this.idle = 0
    this.change({ paused })
  }

  async toTitle(): Promise<void> {
    this.sound.music('title')
    // The road behind the start screen is the one that will be asked for next, so that nobody has to wait for it.
    this.change({ ...FRESH, screen: 'title', area: DARE ? null : this.state.journey.area })
    const laid = this.play(this.title)
    this.tellBooth()
    await laid
  }

  /** True while there is a ride on the road that only needs the word to go. */
  private get waiting(): boolean {
    return this.state.ready && this.race.still
  }

  /** True while the camera still swings from the start screen to the riding position. Nothing should cover that. */
  get takingOff(): boolean {
    return this.live && this.show.camera.mode === 'launch'
  }

  /** True from the start of a ride until the menus come back. */
  private get underway(): boolean {
    const { live, state: { screen } } = this
    return live && (screen === 'race' || screen === 'passage')
  }

  /** Points of the whole way so far. On the way to the hospital, the areas before this one count too. */
  get points(): number {
    const { state: { area, journey }, race: { score } } = this
    return score.total + (area === null ? 0 : pointsBefore(journey, area))
  }

  /** True once the ride has ended and the bike stands still. */
  get parked(): boolean {
    const { phase, player } = this.race
    return phase === 'finished' && player.v < STANDING
  }

  /** The last scene of the story, on the road where it all began. */
  sixWeeksLater(): Promise<void> {
    this.change({ area: 0 })
    return this.play(new Epilogue())
  }

  setMuted(muted: boolean): void {
    this.sound.setMuted(muted)
    savePreferences({ muted })
    this.change({ muted })
  }

  /** Puts a finished race on today's board, tells the crowd's screen, and says where it landed. */
  save(tag: string, stats: RaceStats): { id: string; position: number } {
    const { entries, id, position } = addScore(tag, stats)
    this.patience = SHARING_LIMIT
    savePreferences({ tag })
    this.booth.send({ type: 'scores', entries, newest: id })
    return { id, position }
  }

  // --- The loop -------------------------------------------------------------

  run(): void {
    this.last = performance.now()
    const loop = (now: number) => {
      this.request = requestAnimationFrame(loop)
      const seconds = Math.max(0, (now - this.last) / 1000)
      this.last = now
      if (this.visible && this.pacer.note(seconds)) this.fit()
      this.step(Math.min(seconds, LONGEST_STEP))
      if (this.visible) this.stage.render()
    }
    this.request = requestAnimationFrame(loop)
  }

  halt(): void {
    cancelAnimationFrame(this.request)
  }

  /** True when there is a road, and nothing in front of it. */
  private get visible(): boolean {
    const { ready, screen } = this.state
    return ready && screen !== 'cover' && !(screen === 'passage' && this.closed)
  }

  /** How loud the world is. It fades down under the results, so that the music has the room. */
  private get volume(): number {
    return this.live ? VOLUME[this.state.screen] ?? 0 : 0
  }

  /** Seconds since this screen came up. */
  private get open(): number {
    return (performance.now() - this.openedAt) / 1000
  }

  /** Moves everything on without drawing. */
  step(dt: number): void {
    const input = this.controls.read(dt)
    this.idle += dt
    this.sinceCrowd += dt
    if (this.state.paused) {
      this.show.hold(this.race, dt)
      this.sound.update(this.race, input, 0, dt)
      if (this.idle > PAUSE_LIMIT && this.sinceCrowd < CROWD_GONE) void this.toTitle()
    } else if (!this.visible) {
      // In the middle of the mist, the engine and the radio are all there is.
      this.sound.update(this.race, input, this.volume, dt)
      if (this.live) this.radio.update(dt)
    } else {
      if (this.live) this.stepRace(input, dt)
      else this.stepFilm(dt)
      this.frames.emit(dt)
    }
    if (!this.state.paused) this.moveOn(dt)
  }

  private stepRace(input: RaceInput, dt: number): void {
    const { race, show, sound, radio } = this
    if (this.photoDue) {
      // One frame after the flash, so the screen is white for as long as the photo takes.
      this.photoDue = false
      this.change({ photo: show.photograph(race.player.weapon) })
    }
    race.step(dt, input)
    for (const event of race.drainEvents()) {
      show.handle(event, race)
      sound.handle(event, race)
      radio.hear(event, race)
      this.shudder(event)
      this.events.emit(event)
    }
    // Nobody talks over a takedown.
    if (!race.takedown) radio.update(dt)
    show.update(race, input, dt)
    sound.update(race, input, this.volume, dt)
    this.sinceBooth += dt
    if (this.sinceBooth > BOOTH_EVERY) this.tellBooth()
  }

  private stepFilm(dt: number): void {
    const { film, show } = this
    if (film.over) {
      // The next ride is on the road by the next frame. Until then its first camera angle has to wait.
      if (this.state.reel && this.reel.through) this.entertain(false)
      else void this.play(film)
      return
    }
    const angle = film.cue(dt)
    if (angle) show.camera.switchTo(angle, true)
    const input = film.drive(dt)
    this.race.step(dt, input)
    for (const event of this.race.drainEvents()) show.handle(event, this.race)
    show.update(this.race, input, dt)
    this.sound.update(this.race, input, 0, dt)
  }

  private async play(film: Film): Promise<void> {
    this.live = false
    this.film = film
    await this.lay(film.next(this.state.area))
  }

  /** With nobody around, the start screen shows what a ride is like: all of the reel, then the heart again. */
  private entertain(reel: boolean): void {
    if (!reel) this.idle = 0
    this.change({ reel })
    void this.play(reel ? this.reel : this.title)
  }

  // --- From one ride to the next --------------------------------------------

  private cover(area: number | null): void {
    this.live = false
    this.sound.music('grid')
    this.change({ ...FRESH, screen: 'cover', area })
  }

  /** Puts a ride on its road. Says no if something else was asked for in the meantime. */
  private lay(race: Race): Promise<boolean> {
    this.turn += 1
    const { turn } = this
    const wanted = () => turn === this.turn
    const job = this.laying.then(async () => {
      if (wanted()) await this.build(race)
      if (wanted()) this.change({ ready: true })
      return wanted()
    }).catch((problem: unknown) => {
      console.error(problem)
      this.change({ stuck: true })
      return false
    })
    this.laying = job
    return job
  }

  /** A road that is already there is ready at once. A new one takes a moment, and nothing moves until it is done. */
  private async build(race: Race): Promise<void> {
    const { show, stage } = this
    const fresh = !stage.world.holds(race.track)
    if (fresh) {
      this.change({ ready: false })
      this.sound.holdOn()
      await Promise.all([breathe(), bringFor(race, this.art)])
    }
    this.race = race
    show.enter(race)
    if (!fresh) return
    show.update(race, NEUTRAL_INPUT, 0)
    await stage.rehearse()
  }

  private setOff(area: number | null): void {
    const { race, show, sound, radio } = this
    this.live = true
    this.sinceFinish = 0
    if (this.waiting) {
      race.begin()
      show.camera.switchTo('launch', false)
    } else show.camera.switchTo(race.flyingStart ? 'chase' : area === null ? 'grid' : 'gate', true)
    sound.reset(race)
    if (!race.flyingStart) {
      sound.music('grid')
      radio.tune(area === null ? null : STORY[AREAS[area].id])
    }
    this.change({ ...FRESH, screen: 'race', area })
  }

  private wrapUp(): void {
    const { race: { goal }, state: { area, journey } } = this
    if (goal.kind === 'race') this.toResults(goal.stats)
    else if (goal.kind === 'delivery' && goal.stats && area !== null) {
      if (goal.won) this.goOn(afterWin(journey, area, goal.stats, goal.picked), area)
      else this.toReport(goal.stats, afterLoss(journey, area))
    }
  }

  private toResults(stats: RaceStats | null): void {
    this.photoDue = true
    this.show.flash()
    this.sound.play('shutter')
    this.sound.music('results')
    this.change({ screen: 'results', stats })
  }

  private toReport(report: DeliveryStats, journey: Journey): void {
    saveJourney(journey)
    this.radio.tune(null)
    this.change({ screen: 'report', report, journey })
  }

  /** From the last area to the doors of the hospital, and from any other one straight into the mist that hides the next. */
  private goOn(journey: Journey, from: number): void {
    const { sound, radio } = this
    saveJourney(journey)
    if (isLast(from)) {
      radio.tune(null)
      sound.music('home')
      this.change({ screen: 'ending', journey })
      return
    }
    const chapter = STORY[AREAS[journey.area].id]
    sound.play('mist')
    radio.tune(chapter, chapter.cover)
    this.closed = false
    this.change({ screen: 'passage', journey })
  }

  /** Swaps the road for the next one as soon as nobody can see it, and lets the ride go on once that is there. */
  private passThrough({ ready, area, journey }: GameState): void {
    if (this.closed) {
      if (ready && this.open > STAYS.passage) this.setOff(area)
      return
    }
    if (this.open < MIST_CLOSES) return
    this.closed = true
    const next = newRace(rideTo(journey, journey.area, this.race.kit))
    this.change({ area: journey.area, ready: false })
    void this.lay(next)
  }

  /** Changes screen when it is time to, without anyone pressing anything. */
  private moveOn(dt: number): void {
    const { race, state } = this
    if (state.screen === 'cover' && state.ready && this.open > STAYS.cover) this.setOff(state.area)
    if (state.screen === 'passage') this.passThrough(state)
    if (this.live && race.phase === 'finished') {
      this.sinceFinish += dt
      if (state.screen === 'race' && (swallowed(race) || this.sinceFinish > RESULTS_AFTER[race.goal.kind])) this.wrapUp()
      if (state.screen === 'results' && this.sinceFinish > REEL_AFTER.results) void this.play(this.reel)
    }
    if (state.screen === 'title') {
      const alone = this.idle > REEL_AFTER.title
      if (alone && state.ready && !state.reel) this.entertain(true)
      else if (!alone && state.reel && this.idle > TAP_LANDS) this.entertain(false)
    }
    // Nobody is here any more, so get ready for the next person.
    if (this.idle > this.patience) void this.toTitle()
  }

  private shudder(event: RaceEvent): void {
    const { controls } = this
    if (event.type === 'hit') controls.rumble(event.victim === PLAYER_ID ? 0.9 : event.heavy ? 0.7 : 0.4, event.heavy ? 140 : 80)
    else if (event.type === 'knockout') controls.rumble(0.9, 240)
    else if (event.type === 'wreck') controls.rumble(1, 500)
    else if (event.type === 'crunch' || event.type === 'tankBurst') controls.rumble(0.8, 220)
    else if (event.type === 'gateShut') controls.rumble(1, 380)
    else if (event.type === 'overdrive' && event.on) controls.rumble(event.blast ? 1 : 0.7, event.blast ? 450 : 200)
    else if (event.type === 'overdrive' && event.left > 0) controls.rumble(0.4, 90)
    else if (event.type === 'smashed') controls.rumble(0.8, 160)
    else if (event.type === 'blast' && event.hitPlayer) controls.rumble(1, 320)
    else if (event.type === 'land' && event.rider === PLAYER_ID && event.force > 5) controls.rumble(Math.min(1, event.force / 14), 120)
    else if (event.type === 'bump' || (event.type === 'scrape' && event.rider === PLAYER_ID)) controls.rumble(0.5, 90)
  }

  private pressed(key: MenuKey | SystemKey): void {
    const { paused } = this.state
    const system = key === 'escape' || key === 'start'
    if (this.underway && !paused) {
      if (system) this.pause(true)
      return
    }
    // Start means go on the start screen, and carry on when paused.
    if (system) this.menu.emit(key === 'start' && !paused ? 'confirm' : 'back')
    else this.menu.emit(key)
  }

  private tellBooth(): void {
    this.sinceBooth = 0
    const { race } = this
    const { player, goal, knockouts, overdrive, track: { course } } = race
    const share = (s: number) => clamp01(s / course.length)
    const { id, name } = race.track.stretchAt(player.s)
    const ghost = ghostOf(race)
    this.booth.send({
      type: 'ride',
      ride: {
        riding: this.underway,
        score: Math.round(this.points), mph: Math.round(player.v * MPH), knockouts,
        ...(goal.kind === 'race' && { place: goal.place }), ...(goal.kind === 'delivery' && { charge: goal.charge }),
        ...(ghost && { ghost: { tag: ghost.ride.tag, lead: ghost.timeAt(player.s) - race.time, progress: share(ghost.rider.s) } }),
        overdrive: { meter: overdrive.meter, state: overdrive.state },
        stretch: id, road: name, progress: share(player.s), marks: course.stretches.slice(1).map(({ from }) => share(from)),
      },
    })
  }

  private change(part: Partial<GameState>): void {
    const { screen } = this.state
    this.state = { ...this.state, ...part }
    if (this.state.screen !== screen) {
      this.idle = 0
      this.openedAt = performance.now()
      this.patience = PATIENCE[this.state.screen] ?? Infinity
      this.makeRoom()
    }
    this.changes.emit(this.state)
  }

  private makeRoom(): void {
    const { screen } = this.state
    const wide = window.innerWidth > window.innerHeight * 1.15
    const beside = wide && (screen === 'results' || screen === 'report')
    const below = !wide && (screen === 'results' || screen === 'report')
    this.stage.setAside(beside ? MENU_ROOM.right : 0, below ? MENU_ROOM.up : 0)
  }

  private readonly fit = (): void => {
    const { innerWidth: width, innerHeight: height } = window
    this.stage.resize(width, height, this.pacer.scale)
    this.makeRoom()
  }

  private readonly sleep = (): void => {
    const { hidden } = document
    if (hidden) this.pause(true)
    this.sound.setAsleep(hidden)
    if (hidden && this.pacer.struggling) savePreferences({ quality: 'low' })
  }

  dispose(): void {
    this.halt()
    window.removeEventListener('resize', this.fit)
    document.removeEventListener('visibilitychange', this.sleep)
    this.controls.dispose()
    this.booth.close()
    this.show.dispose()
    this.stage.dispose()
  }
}
