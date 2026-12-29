import { Sound } from '../audio/sound'
import { FONT } from '../font'
import type { Photo } from '../render/photo'
import { QUALITY, guessQuality, type Quality, type QualityId } from '../render/quality'
import { loadSculptures, type Sculptures } from '../render/sculptures'
import { Show } from '../render/show'
import { Stage } from '../render/stage'
import type { RaceEvent } from '../sim/events'
import { MPH, Race, type RaceInput, type RaceStats } from '../sim/race'
import { stretchAt, TRACK_LENGTH } from '../sim/track'
import { Attract } from './attract'
import { BoothLink } from './booth'
import { Controls, type Device, type MenuKey, type SystemKey } from './controls'
import { FramePacer } from './frame-pacer'
import { addScore, loadPreferences, savePreferences } from './scores'
import { Signal } from './signal'

export type Screen = 'title' | 'race' | 'results'

export interface GameState {
  screen: Screen
  paused: boolean
  muted: boolean
  device: Device
  stats: RaceStats | null
  /** The rider at the finish line, for the poster. Arrives just after the results do. */
  photo: Photo | null
}

/** A slow frame never lets the race jump further than this. */
const LONGEST_STEP = 1 / 18
const RESULTS_AFTER = 3.6
/** The road runs out some way past the finish, so the reel takes over before then. */
const REEL_AFTER = 13
/** Seconds without a touch before the results give way to the next person, and once there is a poster to share. */
const IDLE_LIMIT = 45
const SHARING_LIMIT = 150
const BOOTH_EVERY = 0.2
/** How far the picture slides over to make room for the menus: sideways on wide screens, up on tall ones. */
const MENU_ROOM = { right: 0.17, up: 0.075 }

/**
 * Runs one arcade machine: the start screen with the game playing itself, a race,
 * the results, and back again. Knows nothing about how the menus look.
 */
export class Game {
  readonly controls = new Controls()
  readonly pacer = new FramePacer()
  readonly booth = new BoothLink()
  /** Everything that happens in a real race. Quiet while the reel plays. */
  readonly events = new Signal<RaceEvent>()
  /** After every frame, with the seconds it covered. */
  readonly frames = new Signal<number>()
  readonly changes = new Signal<GameState>()
  readonly menu = new Signal<MenuKey>()
  readonly stage: Stage
  readonly show: Show
  readonly sound: Sound
  race: Race
  state: GameState

  private readonly reel = new Attract()
  private live = false
  private request = 0
  private last = 0
  private sinceFinish = 0
  private photoDue = false
  private idle = 0
  private patience = IDLE_LIMIT
  private sinceBooth = 0

  constructor(canvas: HTMLCanvasElement, quality: Quality, sculptures: Sculptures, sound: Sound) {
    this.sound = sound
    const { muted } = loadPreferences()
    this.state = { screen: 'title', paused: false, muted, device: this.controls.device, stats: null, photo: null }
    sound.setMuted(muted)
    this.race = new Race(1)
    this.stage = new Stage(canvas, quality)
    this.show = new Show(this.stage, quality, sculptures, this.race)
    this.show.weather.onStrike = (distance) => this.live && sound.thunder(distance)
    this.show.onFirework = (distance) => this.live && sound.play('firework', Math.min(1, 34 / distance))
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
    this.toTitle()
  }

  // --- What the menus can ask for ------------------------------------------

  start(): void {
    this.race = new Race(Math.floor(Math.random() * 1e9))
    this.live = true
    this.sinceFinish = 0
    this.show.reset()
    this.show.camera.switchTo('grid', true)
    this.sound.reset()
    this.sound.play('uiConfirm')
    this.sound.music('grid')
    this.change({ screen: 'race', paused: false, stats: null, photo: null })
  }

  pause(paused: boolean): void {
    if (this.state.screen !== 'race' || this.race.phase === 'finished' || paused === this.state.paused) return
    this.sound.play(paused ? 'uiBack' : 'uiConfirm')
    this.change({ paused })
  }

  toTitle(): void {
    this.playReel()
    this.sound.music('title')
    this.change({ screen: 'title', paused: false, stats: null, photo: null })
    this.tellBooth()
  }

  setMuted(muted: boolean): void {
    this.sound.setMuted(muted)
    savePreferences({ muted })
    this.change({ muted })
  }

  /** Puts the finished race on today's board, tells the crowd's screen, and says where it landed. */
  save(tag: string): number {
    const { stats } = this.state
    if (!stats) return 0
    const { entries, id } = addScore(tag, stats)
    this.patience = SHARING_LIMIT
    savePreferences({ tag })
    this.booth.send({ type: 'scores', entries, newest: id })
    return entries.findIndex((entry) => entry.id === id) + 1
  }

  // --- The loop -------------------------------------------------------------

  run(): void {
    this.last = performance.now()
    const loop = (now: number) => {
      this.request = requestAnimationFrame(loop)
      const seconds = Math.max(0, (now - this.last) / 1000)
      this.last = now
      if (this.pacer.note(seconds)) this.fit()
      this.step(Math.min(seconds, LONGEST_STEP))
      this.stage.render()
    }
    this.request = requestAnimationFrame(loop)
  }

  halt(): void {
    cancelAnimationFrame(this.request)
  }

  /** Moves everything on without drawing. */
  step(dt: number): void {
    const input = this.controls.read(dt)
    this.idle += dt
    if (this.state.paused) {
      this.sound.update(this.race, input, 0, dt)
      return
    }
    if (this.live) this.stepRace(input, dt)
    else this.stepReel(dt)
    this.moveOn(dt)
    this.frames.emit(dt)
  }

  private stepRace(input: RaceInput, dt: number): void {
    const { race, show, sound } = this
    if (this.photoDue) {
      // One frame after the flash, so the screen is white for as long as the photo takes.
      this.photoDue = false
      this.change({ photo: show.photograph(race.player.weapon) })
    }
    race.step(dt, input)
    for (const event of race.drainEvents()) {
      show.handle(event, race)
      sound.handle(event, race)
      if (event.type === 'go') show.camera.switchTo('chase', false)
      this.shudder(event)
      this.events.emit(event)
    }
    show.update(race, input, dt)
    // The world fades down under the results, so the music has the room.
    sound.update(race, input, this.state.screen === 'results' ? 0.3 : 1, dt)
    this.sinceBooth += dt
    if (this.sinceBooth > BOOTH_EVERY) this.tellBooth()
  }

  private stepReel(dt: number): void {
    const { reel, show } = this
    if (reel.over) this.playReel()
    const angle = reel.cue()
    if (angle) show.camera.switchTo(angle, true)
    const input = reel.drive(dt)
    this.race.step(dt, input)
    for (const event of this.race.drainEvents()) show.handle(event, this.race)
    show.update(this.race, input, dt)
    this.sound.update(this.race, input, 0, dt)
  }

  private playReel(): void {
    this.live = false
    this.race = this.reel.next()
    this.show.reset()
  }

  private toResults(): void {
    this.idle = 0
    this.patience = IDLE_LIMIT
    this.photoDue = true
    this.show.flash()
    this.sound.play('shutter')
    this.sound.music('results')
    this.change({ screen: 'results', stats: this.race.stats })
  }

  /** Changes screen when it is time to, without anyone pressing anything. */
  private moveOn(dt: number): void {
    const { race, state } = this
    if (this.live && race.phase === 'finished') {
      this.sinceFinish += dt
      if (state.screen === 'race' && this.sinceFinish > RESULTS_AFTER) this.toResults()
      if (this.sinceFinish > REEL_AFTER) this.playReel()
    }
    // Nobody is here any more, so get ready for the next person.
    if (state.screen === 'results' && this.idle > this.patience) this.toTitle()
  }

  private shudder(event: RaceEvent): void {
    const { controls } = this
    if (event.type === 'hit') controls.rumble(event.victim === 0 ? 0.9 : event.heavy ? 0.7 : 0.4, event.heavy ? 140 : 80)
    else if (event.type === 'knockout') controls.rumble(0.9, 240)
    else if (event.type === 'wreck') controls.rumble(1, 500)
    else if (event.type === 'blast' && event.hitPlayer) controls.rumble(1, 320)
    else if (event.type === 'land' && event.rider === 0 && event.force > 5) controls.rumble(Math.min(1, event.force / 14), 120)
    else if (event.type === 'bump' || (event.type === 'scrape' && event.rider === 0)) controls.rumble(0.5, 90)
  }

  private pressed(key: MenuKey | SystemKey): void {
    const { screen, paused } = this.state
    const system = key === 'escape' || key === 'start'
    if (screen === 'race' && !paused) {
      if (system) this.pause(true)
      return
    }
    // Start means go on the start screen, and carry on when paused.
    if (system) this.menu.emit(key === 'start' && !paused ? 'confirm' : 'back')
    else this.menu.emit(key)
  }

  private tellBooth(): void {
    this.sinceBooth = 0
    const { race, state } = this
    this.booth.send({
      type: 'ride',
      ride: {
        riding: this.live && state.screen === 'race', score: Math.round(race.score.total), place: race.place, mph: Math.round(race.player.v * MPH),
        knockouts: race.knockouts, progress: Math.min(1, race.player.s / TRACK_LENGTH), stretch: stretchAt(race.player.s).name,
      },
    })
  }

  private change(part: Partial<GameState>): void {
    const { screen } = this.state
    this.state = { ...this.state, ...part }
    if (this.state.screen !== screen) this.makeRoom()
    this.changes.emit(this.state)
  }

  private makeRoom(): void {
    const { screen } = this.state
    const wide = window.innerWidth > window.innerHeight * 1.15
    this.stage.setAside(wide && screen !== 'race' ? MENU_ROOM.right : 0, !wide && screen === 'results' ? MENU_ROOM.up : 0)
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

/** Lets the browser draw the loading screen between heavy jobs. */
const breathe = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)))

function chooseQuality(): Quality {
  const asked = new URLSearchParams(location.search).get('quality') ?? loadPreferences().quality
  return asked && asked in QUALITY ? QUALITY[asked as QualityId] : guessQuality()
}

/** Gets everything ready, reporting how far along it is from 0 to 1. */
export async function loadGame(canvas: HTMLCanvasElement, progress: (share: number) => void): Promise<Game> {
  const models = loadSculptures()
  // Signs, bike numbers and posters are painted with this font, so it has to be here first.
  await Promise.all(['600', '800', 'italic 800'].map((style) => document.fonts.load(`${style} 64px ${FONT}`))).catch(() => {})
  const sculptures = await models
  progress(0.15)
  await breathe()
  const sound = new Sound()
  await sound.prepare().catch((problem: unknown) => console.warn('No sound on this device.', problem))
  progress(0.4)
  await breathe()
  const game = new Game(canvas, chooseQuality(), sculptures, sound)
  progress(0.8)
  await breathe()
  // The first frame builds every shader. Better behind the loading screen than in the first corner.
  game.step(1 / 60)
  game.stage.render()
  progress(1)
  await breathe()
  game.run()
  return game
}
