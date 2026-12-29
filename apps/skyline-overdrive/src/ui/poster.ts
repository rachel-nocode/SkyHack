import { FONT } from '../font'
import type { Photo } from '../render/photo'
import type { RaceStats } from '../sim/quick-race'
import { clock, ordinal, points, verdict } from './format'

/** One finished race, signed. */
export interface Run {
  tag: string
  stats: RaceStats
  day: Date
}

type Words = ReturnType<typeof posterWords>

interface Sheet {
  pen: CanvasRenderingContext2D
  width: number
  height: number
}

const INK = '12 19 34'
const PAPER = '#fff7ec'
const DIM = '#cdd2dd'
const CORAL = '#ff6b3d'
const SUN = '#ffd166'
const MARGIN = 58

const italic = (size: number) => `italic 800 ${size}px ${FONT}`
const heavy = (size: number) => `800 ${size}px ${FONT}`
const plain = (size: number) => `600 ${size}px ${FONT}`

/** Every word on the poster, all of it from this one run. */
export function posterWords({ tag, stats, day }: Run) {
  return {
    tag,
    place: String(stats.place),
    ordinal: ordinal(stats.place).toUpperCase(),
    time: clock(stats.seconds),
    rank: stats.rank,
    facts: [`${points(stats.score)} points`, `${stats.knockouts} ${stats.knockouts === 1 ? 'knockout' : 'knockouts'}`, `${stats.topSpeedMph} mph`],
    verdict: verdict(stats),
    day: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  }
}

export function posterName({ tag, stats }: Run): string {
  return `skyline-overdrive-${tag.toLowerCase()}-${stats.place}${ordinal(stats.place)}.jpg`
}

/** Draws the finish-line photo with the rider's tag towering behind them and their numbers below. */
export function drawPoster(photo: Photo, run: Run): HTMLCanvasElement {
  const { width, height } = photo.whole
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const sheet: Sheet = { pen: canvas.getContext('2d')!, width, height }
  const { pen } = sheet
  const words = posterWords(run)
  pen.textBaseline = 'alphabetic'
  pen.drawImage(photo.whole, 0, 0)
  // The rider goes back in at full brightness, so dimming the whole picture makes them stand out.
  shade(sheet, [[0, 0.8], [0.5, 0.36], [0.74, 0.22], [1, 0.2]])
  drawTag(sheet, words.tag)
  pen.save()
  pen.shadowColor = `rgb(${INK} / 0.75)`
  pen.shadowBlur = 50
  pen.drawImage(photo.rider, 0, 0)
  pen.restore()
  drawEmbers(sheet)
  shade(sheet, [[0, 0], [0.6, 0], [0.8, 0.62], [0.9, 0.92], [1, 0.96]])
  drawHeader(sheet, words)
  drawNumbers(sheet, words)
  return canvas
}

/** Darkens the picture by a different amount at each height. */
function shade({ pen, width, height }: Sheet, stops: ReadonlyArray<readonly [at: number, dark: number]>): void {
  const fade = pen.createLinearGradient(0, 0, 0, height)
  for (const [at, dark] of stops) fade.addColorStop(at, `rgb(${INK} / ${dark})`)
  pen.fillStyle = fade
  pen.fillRect(0, 0, width, height)
}

/** Where the tag goes, and how far its lower half slips sideways, as a share of the letter size. */
const TAG = { top: 96, side: 34, tallest: 500, slip: 0.036, gap: 0.026 }

/** Three giant letters, sliced by the horizon like the name of the game. */
function drawTag({ pen, width, height }: Sheet, tag: string): void {
  pen.textAlign = 'left'
  const measure = (size: number) => {
    pen.font = italic(size)
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, actualBoundingBoxAscent: tall } = pen.measureText(tag)
    return { left, reach: left + right + size * TAG.slip, tall }
  }
  const trial = measure(100)
  // As wide as the poster, unless the letters are so narrow that they would tower over the rider.
  const size = 100 * Math.min((width - TAG.side * 2) / trial.reach, TAG.tallest / trial.tall)
  const { left, reach, tall } = measure(size)
  const start = (width - reach) / 2 + left
  const base = TAG.top + tall
  const cut = (x: number) => base - tall * (0.36 + 0.13 * (x / width))
  const half = (edge: number, gap: number, slip: number, colors: readonly [string, string]) => {
    const fill = pen.createLinearGradient(0, TAG.top, 0, base)
    fill.addColorStop(0, colors[0])
    fill.addColorStop(1, colors[1])
    pen.save()
    pen.beginPath()
    pen.moveTo(0, cut(0) + gap)
    pen.lineTo(width, cut(width) + gap)
    pen.lineTo(width, edge)
    pen.lineTo(0, edge)
    pen.clip()
    pen.fillStyle = fill
    pen.fillText(tag, start + slip, base)
    pen.restore()
  }
  half(0, 0, 0, [PAPER, '#f6dcc4'])
  half(height, size * TAG.gap, size * TAG.slip, ['#ff8a55', '#f24d28'])
}

const EMBERS = { count: 90, colors: ['255 209 102', '255 107 61'] }

/** Sparks drifting past the lens. Every eleventh is close enough to blur. */
function drawEmbers({ pen, width, height }: Sheet): void {
  pen.save()
  pen.globalCompositeOperation = 'lighter'
  for (let i = 0; i < EMBERS.count; i += 1) {
    const close = i % 11 === 0
    const size = close ? 9 + Math.random() * 15 : 1.6 + Math.random() * 3.4
    const color = EMBERS.colors[i % 2]
    const glow = pen.createRadialGradient(0, 0, 0, 0, 0, size)
    glow.addColorStop(0, `rgb(${color} / ${close ? 0.34 : 1})`)
    glow.addColorStop(close ? 0.7 : 0.35, `rgb(${color} / ${close ? 0.22 : 0.75})`)
    glow.addColorStop(1, `rgb(${color} / 0)`)
    pen.save()
    pen.translate(Math.random() * width, height * (0.2 + 0.62 * Math.sqrt(Math.random())))
    pen.rotate(-0.5 + Math.random() * 0.3)
    pen.scale(close ? 1.25 : 1 + Math.random() * 3.4, 1)
    pen.fillStyle = glow
    pen.fillRect(-size, -size, size * 2, size * 2)
    pen.restore()
  }
  pen.restore()
}

/** Writes one piece of text and returns where it ends. */
function write({ pen }: Sheet, text: string, x: number, y: number, font: string, color: string): number {
  pen.textAlign = 'left'
  pen.font = font
  pen.fillStyle = color
  pen.fillText(text, x, y)
  return x + pen.measureText(text).width
}

function drawHeader(sheet: Sheet, { day }: Words): void {
  const base = 66
  const next = write(sheet, 'SKYLINE ', MARGIN - 6, base, italic(52), PAPER)
  write(sheet, 'OVERDRIVE', next, base, italic(52), CORAL)
  const { pen, width } = sheet
  pen.font = plain(40)
  write(sheet, day, width - MARGIN + 6 - pen.measureText(day).width, base, pen.font, PAPER)
}

function drawNumbers(sheet: Sheet, words: Words): void {
  const { width, height } = sheet
  const base = height - 150
  const afterPlace = write(sheet, words.place, MARGIN - 10, base, italic(276), PAPER)
  const afterOrdinal = write(sheet, words.ordinal, afterPlace + 4, base - 119, italic(104), CORAL)
  write(sheet, words.time, afterOrdinal + 26, base, italic(172), SUN)
  write(sheet, words.facts.join('    '), MARGIN, height - 88, plain(48), PAPER)
  write(sheet, words.verdict, MARGIN, height - 38, plain(40), DIM)
  drawStamp(sheet, words.rank, width - 150, height - 200)
}

function drawStamp({ pen }: Sheet, rank: string, x: number, y: number): void {
  pen.save()
  pen.translate(x, y)
  pen.rotate(0.12)
  pen.strokeStyle = pen.fillStyle = SUN
  pen.lineWidth = 9
  pen.font = heavy(170)
  pen.textAlign = 'center'
  const { width } = pen.measureText(rank)
  pen.beginPath()
  pen.roundRect(-width / 2 - 36, -90, width + 72, 180, 15)
  pen.stroke()
  pen.fillText(rank, 0, 60)
  pen.restore()
}
