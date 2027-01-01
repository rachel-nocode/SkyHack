import { bringAll, loadArt } from '../src/render/art'
import { guessQuality, QUALITY, type QualityId } from '../src/render/quality'
import { Show } from '../src/render/show'
import { Stage } from '../src/render/stage'
import { Race } from '../src/sim/race'
import { FlashCounter, KINDS, quarters, type Kind } from './flashes'
import { Playback, STEP } from './playback'
import { TRIPS, type Trip } from './trips'

/**
 * Developer-only page that goes on every ride there is and looks for flashing that could harm people with epilepsy.
 * The rule for television and for websites: no more than three flashes in any one second, over a quarter of the
 * picture or more, be it of light or of strong red. Open /dev/flash-check.html. Add ?quality=high to pick a quality, ?rides=0,3 to go on only some of the
 * rides, and &from=1200&to=1400 to look at only these metres of them. Words on top of the picture are not in it.
 */

/** A tiny picture is enough, and quick to draw. */
const SIZE = { width: 192, height: 108 }
/** Steps of the ride between two pictures. */
const EVERY = 2
const A_SECOND = Math.round(1 / (EVERY * STEP))
const ALLOWED = 3

interface Worst {
  flashes: number
  /** Metres along the road. */
  at: number
  /** All the pictures of that second, if it was too much. */
  pictures: string[]
}

const [title] = document.getElementsByTagName('h1')
const [note] = document.getElementsByTagName('p')
const [facts] = document.getElementsByTagName('dl')
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const art = await loadArt(new Race(1))
await bringAll(art)
const asked = new URLSearchParams(location.search)
const quality = QUALITY[asked.get('quality') as QualityId] ?? guessQuality()
const chosen = asked.get('rides')?.split(',').map(Number) ?? TRIPS.map((_, i) => i)
const from = Number(asked.get('from') ?? -Infinity)
const to = Number(asked.get('to') ?? Infinity)
const stage = new Stage(canvas, quality, art)
stage.resize(SIZE.width, SIZE.height)
const show = new Show(stage, quality, art)
const gl = stage.renderer.getContext()
const pixels = new Uint8Array(canvas.width * canvas.height * 4)

/** Draws a picture and measures every quarter of it. */
function look(): Record<Kind, number[]> {
  stage.render()
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  return quarters(pixels, canvas.width, canvas.height)
}

/** Gives back a function that looks at the next picture, and says how many flashes there were in the last second. */
function watcher(): () => number {
  const first = look()
  const counters = KINDS.flatMap((kind) => first[kind].map(() => new FlashCounter(kind)))
  let pictures = 0
  return () => {
    const seen = look()
    pictures += 1
    return Math.max(...KINDS.flatMap((kind) => seen[kind]).map((amount, i) => counters[i].see(amount, pictures / A_SECOND)))
  }
}

/** A blinding light that goes on and off seven times a second. No ride has one, so this shows if the iris in `iris.ts` works. */
function strobe(): number {
  const { lens } = stage.post
  const next = watcher()
  return Math.max(...Array.from({ length: A_SECOND * 3 }, (_, i) => {
    lens.watched += EVERY * STEP
    lens.flash = i % 4 < 2 ? 0.6 : 0
    return next()
  }))
}

async function watch(trip: Trip): Promise<Worst> {
  const { name, afterwards = 3 } = trip
  const playback = new Playback(show, trip)
  const { race } = playback
  while (race.player.s < from) playback.skip()
  const next = watcher()
  const lately: string[] = []
  let worst: Worst = { flashes: 0, at: 0, pictures: [] }
  for (let pictures = 0, over = 0; over < afterwards && race.player.s < to; pictures += 1) {
    for (let i = 0; i < EVERY; i += 1) playback.step()
    if (race.phase === 'finished') over += EVERY * STEP
    const flashes = next()
    lately.push(canvas.toDataURL('image/jpeg', 0.8))
    if (lately.length > A_SECOND) lately.shift()
    if (flashes > worst.flashes) worst = { flashes, at: race.player.s, pictures: flashes > ALLOWED ? [...lately] : [] }
    if (pictures % A_SECOND > 0) continue
    note.textContent = `${name}: ${Math.round(race.player.s).toLocaleString('en-US')} m.`
    await new Promise((done) => requestAnimationFrame(done))
  }
  return worst
}

let tooMuch = 0
function report(what: string, flashes: number, where = '', pictures: string[] = []): void {
  if (flashes > ALLOWED) tooMuch += 1
  const name = document.createElement('dt')
  const found = document.createElement('dd')
  name.textContent = what
  found.textContent = flashes === 0 ? 'no flashes' : `${flashes} in the busiest second${where}`
  found.append(...pictures.map((src) => Object.assign(new Image(), { src, width: SIZE.width })))
  facts.append(name, found)
}

title.textContent = 'Checking'
for (const number of chosen) {
  const { flashes, at, pictures } = await watch(TRIPS[number])
  report(TRIPS[number].name, flashes, `, at ${Math.round(at).toLocaleString('en-US')} m`, pictures)
}
report('A blinking light', strobe())
title.textContent = tooMuch === 0 ? 'Nothing flashes too fast' : `Too much flashing in ${tooMuch} of ${chosen.length + 1}`
note.textContent = `No more than ${ALLOWED} flashes in any one second are allowed.`
document.body.classList.add('done')
