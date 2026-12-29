import * as THREE from 'three'
import { Mixer } from '../src/audio/mixer'
import { bringAll, loadArt } from '../src/render/art'
import { FullscreenPass, screenMaterial } from '../src/render/bake'
import { guessQuality, QUALITY, type QualityId } from '../src/render/quality'
import { Show } from '../src/render/show'
import { Stage } from '../src/render/stage'
import type { RaceEventType } from '../src/sim/events'
import { Race } from '../src/sim/race'
import { Playback, STEP } from './playback'
import { beStrict } from './strict-maths'

/**
 * Developer-only page that rides the whole road twice and counts broken pixels: the black dots and white glare
 * that iPhones draw when a shader gets a sum wrong. Devices that forgive those sums are made strict first.
 * It also times the pictures and tries the sound. Open /dev/phone-check.html on a computer, or on a phone on the
 * same Wi-Fi. Add ?quality=high to pick a quality.
 */

/** An expert who wins, and a beginner who gets hit a lot. */
const RIDES = [{ seed: 44, skill: 0.95 }, { seed: 7, skill: 0.35 }]
/** Metres between pictures. */
const EVERY = 50
/** These get a few pictures of their own, this many seconds apart. */
const MOMENTS: ReadonlySet<RaceEventType> = new Set(['knockout', 'wreck', 'blast', 'leap', 'land', 'finish'])
const CLOSE_UPS = 4
const BETWEEN_CLOSE_UPS = 0.25
/** Seconds to keep watching after the line, while the rider celebrates. */
const AFTERWARDS = 3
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
const asked = new URLSearchParams(location.search).get('quality') as QualityId
const quality = QUALITY[asked] ?? guessQuality()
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

async function ride({ seed, skill }: (typeof RIDES)[number], name: string): Promise<void> {
  const playback = new Playback(show, seed, skill)
  const { race } = playback
  let due = 0
  let closeUps = 0
  let wait = 0
  let afterwards = 0
  while (afterwards < AFTERWARDS) {
    if (playback.step().some(({ type }) => MOMENTS.has(type))) closeUps = CLOSE_UPS
    if (race.phase === 'finished') afterwards += STEP
    wait -= STEP
    const { s } = race.player
    const closeUp = closeUps > 0 && wait <= 0
    if (!closeUp && s < due) continue
    if (closeUp) {
      closeUps -= 1
      wait = BETWEEN_CLOSE_UPS
    } else due = s + EVERY
    look(`${name}, ${Math.round(s)} m`)
    note.textContent = `${name}: ${Math.round(s).toLocaleString('en-US')} m. ${times.length} pictures so far.`
    await nextFrame()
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
  note.textContent = `Looked at ${times.length} pictures from two whole rides.`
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
  await ride(RIDES[0], 'Expert')
  await ride(RIDES[1], 'Beginner')
  report()
} else {
  title.textContent = 'This device can’t be checked'
  note.textContent = 'It hides broken numbers, or won’t let the page read the picture back.'
}
