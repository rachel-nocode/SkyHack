import * as THREE from 'three'
import { Mixer } from '../src/audio/mixer'
import { Epilogue } from '../src/play/epilogue'
import { champion } from '../src/play/scores'
import { bringAll, loadArt } from '../src/render/art'
import { FullscreenPass, screenMaterial } from '../src/render/bake'
import { guessQuality, QUALITY, type QualityId } from '../src/render/quality'
import { Show } from '../src/render/show'
import { Stage } from '../src/render/stage'
import { AREAS, deliveryThrough } from '../src/sim/areas'
import type { RaceEventType } from '../src/sim/events'
import type { PowerId } from '../src/sim/powers'
import { quickRace } from '../src/sim/quick-race'
import { Race, type Ride } from '../src/sim/race'
import { Playback, STEP } from './playback'
import { beStrict } from './strict-maths'

/**
 * Developer-only page that goes on every ride there is and counts broken pixels: the black dots and white glare
 * that iPhones draw when a shader gets a sum wrong. Devices that forgive those sums are made strict first.
 * It also times the pictures and tries the sound. Open /dev/phone-check.html on a computer, or on a phone on the
 * same Wi-Fi. Add ?quality=high to pick a quality, and ?rides=0,3 to go on only some of the rides.
 */

interface Trip {
  name: string
  seed: number
  /** 1 rides like a champion. Low numbers get hit a lot. */
  skill: number
  ride: Ride
  /** Seconds to keep watching after the line, while the rider celebrates. */
  afterwards?: number
}

/** With the champion's ghost along, the way anyone else rides it. */
const RACE = quickRace(champion())
/** Every area but the first is reached at full speed, out of the cloud behind the last gate. */
const ARRIVING = { ...new Race(1).kit, v: 60 }
/** What the rider has picked up by then. Shared out so that each power is seen on one of the rides. */
const PICKED: readonly PowerId[][] = [[], ['wire', 'ram', 'dynamo'], ['boots', 'spikes', 'guard'], ['arm', 'fuse', 'magnet'], ['wire', 'ram', 'guard', 'magnet']]
const TRIPS: readonly Trip[] = [
  { name: 'Quick race, expert', seed: 44, skill: 0.95, ride: RACE },
  { name: 'Quick race, beginner', seed: 7, skill: 0.35, ride: RACE },
  ...AREAS.map((area, i) => ({
    name: area.name, seed: 7, skill: 0.85, afterwards: area.arrival && 14,
    ride: deliveryThrough(area, { kit: i > 0 ? ARRIVING : undefined, powers: PICKED[i] }),
  })),
]
const LAST_SCENE = TRIPS.length
/** Metres to watch of the last scene. */
const SCENERY = 1100
/** Metres between pictures. */
const EVERY = 50
/** These get a few pictures of their own, this many seconds apart. */
const MOMENTS: ReadonlySet<RaceEventType> = new Set(['knockout', 'wreck', 'blast', 'leap', 'land', 'finish', 'power', 'arc', 'rammed', 'spared'])
const CLOSE_UPS = 4
const BETWEEN_CLOSE_UPS = 0.25
/** A screen that shows 60 pictures a second needs each one within this many milliseconds. */
const SMOOTH = 1000 / 60

interface Trouble {
  where: string
  broken: number
  picture: string
}

/** Counts pixels that are not numbers, and finds the first. In half floats, all five middle bits are set. */
function findBroken(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): { broken: number; x: number; y: number } {
  const { width, height } = target
  const halves = new Uint16Array(width * height * 4)
  renderer.readRenderTargetPixels(target, 0, 0, width, height, halves)
  let broken = 0
  let first = 0
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    if (![0, 1, 2, 3].some((channel) => (halves[pixel * 4 + channel] & 0x7c00) === 0x7c00)) continue
    first = broken === 0 ? pixel : first
    broken += 1
  }
  return { broken, x: (first % width) / width, y: 1 - Math.floor(first / width) / height }
}

/** Makes a broken picture on purpose. If that can't be seen, a clean result would mean nothing. */
function seesTrouble(): boolean {
  const renderer = new THREE.WebGLRenderer()
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })
  const material = screenMaterial('uniform float uBelow; void main() { gl_FragColor = vec4(pow(uBelow, 1.3)); }', { uBelow: { value: -0.02 } })
  const pass = new FullscreenPass()
  pass.render(renderer, material, target)
  const { broken } = findBroken(renderer, target)
  for (const used of [target, material, pass, renderer]) used.dispose()
  return broken === 4
}

const honest = seesTrouble()
if (!honest) beStrict()

const [title] = document.getElementsByTagName('h1')
const [note] = document.getElementsByTagName('p')
const [facts] = document.getElementsByTagName('dl')
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const art = await loadArt(new Race(1))
await bringAll(art)
const asked = new URLSearchParams(location.search)
const quality = QUALITY[asked.get('quality') as QualityId] ?? guessQuality()
const chosen = asked.get('rides')?.split(',').map(Number) ?? Array.from({ length: LAST_SCENE + 1 }, (_, i) => i)
const stage = new Stage(canvas, quality, art)
stage.resize(innerWidth, innerHeight)
const { renderer } = stage
const show = new Show(stage, quality, art)
const times: number[] = []
const troubles: Trouble[] = []

/** Draws one picture, times it, and keeps it if anything is broken. */
function look(where: string): void {
  const from = performance.now()
  stage.render()
  // Reading one pixel back makes the page wait until the graphics card has finished.
  const gl = renderer.getContext()
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  times.push(performance.now() - from)
  const { broken, x, y } = findBroken(renderer, stage.post.scene)
  if (broken === 0) return
  const spot = `${Math.round(x * 100)}% across and ${Math.round(y * 100)}% down`
  troubles.push({ where: `${where}, first one ${spot}`, broken, picture: canvas.toDataURL('image/jpeg', 0.8) })
}

const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))

/** Takes a picture, says so, and gives the page a moment to breathe. */
async function snap(name: string, s: number): Promise<void> {
  look(`${name}, ${Math.round(s)} m`)
  note.textContent = `${name}: ${Math.round(s).toLocaleString('en-US')} m. ${times.length} pictures so far.`
  await nextFrame()
}

async function travel({ name, seed, skill, ride, afterwards = 3 }: Trip): Promise<void> {
  const playback = new Playback(show, seed, skill, ride)
  const { race } = playback
  let due = -Infinity
  let closeUps = 0
  let wait = 0
  let over = 0
  while (over < afterwards) {
    if (playback.step().some(({ type }) => MOMENTS.has(type))) closeUps = CLOSE_UPS
    if (race.phase === 'finished') over += STEP
    wait -= STEP
    const { s } = race.player
    const closeUp = closeUps > 0 && wait <= 0
    if (!closeUp && s < due) continue
    if (closeUp) {
      closeUps -= 1
      wait = BETWEEN_CLOSE_UPS
    } else due = s + EVERY
    await snap(name, s)
  }
}

async function lastScene(): Promise<void> {
  const film = new Epilogue()
  const race = film.next()
  show.enter(race)
  const { player } = race
  const end = player.s + SCENERY
  for (let due = player.s; player.s < end;) {
    const angle = film.cue(STEP)
    if (angle) show.camera.switchTo(angle, true)
    const input = film.drive(STEP)
    race.step(STEP, input)
    race.drainEvents()
    show.update(race, input, STEP)
    if (player.s < due && !angle) continue
    due = player.s + EVERY
    await snap('Last scene', player.s)
  }
}

/** Speakers and headphones run at different rates, and part of the sound has to match exactly. */
function sound(): string {
  try {
    const { ctx } = new Mixer(new AudioContext())
    return `works, at ${ctx.sampleRate.toLocaleString('en-US')} samples a second`
  } catch (problem) {
    return `broken: ${String(problem)}`
  }
}

/** The name of the graphics chip, where the browser gives it away. */
function graphics(): string {
  const gl = renderer.getContext()
  const naming = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(naming ? naming.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

function report(): void {
  const { width, height } = stage.post.scene
  const sorted = times.toSorted((a, b) => a - b)
  const usual = sorted[Math.floor(sorted.length / 2)]
  const slow = sorted[Math.floor(sorted.length * 0.95)]
  title.textContent = troubles.length === 0 ? 'No broken pixels' : `Broken pixels in ${troubles.length} pictures`
  note.textContent = `Looked at ${times.length} pictures from ${chosen.length} whole ${chosen.length === 1 ? 'ride' : 'rides'}.`
  const rows = {
    'Usual picture': `${usual.toFixed(1)} ms`,
    'Slow picture': `${slow.toFixed(1)} ms`,
    'Smooth needs': `under ${SMOOTH.toFixed(1)} ms`,
    'Picture size': `${width} × ${height}, ${quality.id} quality`,
    'Graphics': graphics(),
    'Sound': sound(),
    'Maths': honest ? 'this device’s own' : 'made as strict as an iPhone’s, which is slower',
  }
  facts.replaceChildren(...Object.entries(rows).flatMap((row) => row.map((text, i) => {
    const cell = document.createElement(i === 0 ? 'dt' : 'dd')
    cell.textContent = text
    return cell
  })))
  facts.after(...troubles.slice(0, 12).map(({ where, broken, picture }) => {
    const figure = document.createElement('figure')
    const caption = document.createElement('figcaption')
    caption.textContent = `${broken} broken at ${where}`
    figure.append(caption, Object.assign(new Image(), { src: picture }))
    return figure
  }))
  document.body.classList.add('done')
}

title.textContent = 'Checking'
if (honest || seesTrouble()) {
  for (const number of chosen) await (number === LAST_SCENE ? lastScene() : travel(TRIPS[number]))
  report()
} else {
  title.textContent = 'This device can’t be checked'
  note.textContent = 'It hides broken numbers, or won’t let the page read the picture back.'
}
