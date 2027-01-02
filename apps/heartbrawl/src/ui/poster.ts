import { NAME } from '../name'
import type { Photo } from '../render/photo'
import type { RaceStats } from '../sim/quick-race'
import { clock, ordinal, points, verdict } from './format'
import { cover, heavy, INK, PAPER, print, RED, STAMP, typed, type Textures } from './paper/print'

/** One finished race, signed. */
export interface Run {
  tag: string
  stats: RaceStats
  day: Date
}

type Words = ReturnType<typeof posterWords>
type Pen = CanvasRenderingContext2D

const MARGIN = 46
/** The strip of photo, torn off above and below. Pixels from the top. */
const PHOTO = { from: 250, to: 1010, tooth: 17 }
/** The three letters: how far down their tops are, and how high they may be. */
const TAG = { top: 104, tallest: 330 }
/** The round stamp: how far its middle is from the right edge, and how big it is. */
const RANK = { right: 144, radius: 100 }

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
  return `${NAME}-${tag}-${stats.place}${ordinal(stats.place)}.jpg`.toLowerCase()
}

/** The rider's letters across the top, a strip of the finish-line photo gone cold, the rider in full colour in front of it all, and their numbers below. */
export function drawPoster(photo: Photo, run: Run, { paper, ink }: Textures): HTMLCanvasElement {
  const { width, height } = photo.whole
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const pen = canvas.getContext('2d')!
  const words = posterWords(run)
  pen.fillStyle = PAPER
  pen.fillRect(0, 0, width, height)
  cover(pen, paper, 'multiply')
  drawPhoto(pen, photo.whole)
  print(pen, ink, (letters) => {
    drawTag(letters, words.tag)
    drawNumbers(letters, words)
    drawRank(letters, words.rank)
  })
  drawSmall(pen, words)
  pen.save()
  pen.shadowColor = '#04080cb3'
  pen.shadowBlur = 44
  pen.shadowOffsetY = 10
  pen.drawImage(photo.rider, 0, 0)
  pen.restore()
  return canvas
}

/** As cold and grey as the world is while a ride waits. */
function drawPhoto(pen: Pen, whole: HTMLCanvasElement): void {
  const { width } = whole
  const { from, to, tooth } = PHOTO
  const steps = Math.round(width / tooth)
  const at = (i: number) => (i / steps) * width
  pen.save()
  pen.beginPath()
  for (let i = 0; i <= steps; i += 1) pen.lineTo(at(i), from + (i % 2) * tooth)
  for (let i = steps; i >= 0; i -= 1) pen.lineTo(at(i), to - (i % 2) * tooth)
  pen.clip()
  pen.drawImage(whole, 0, 0)
  for (const [how, color] of [['saturation', '#808080'], ['screen', '#262d31'], ['multiply', '#cfe0ea']] as const) {
    pen.globalCompositeOperation = how
    pen.fillStyle = color
    pen.fillRect(0, from, width, to - from)
  }
  pen.restore()
}

/** Three giant letters, as wide as the poster unless they would get too high. */
function drawTag(pen: Pen, tag: string): void {
  const { width } = pen.canvas
  const measure = (size: number) => {
    pen.font = heavy(size)
    pen.letterSpacing = `${-0.045 * size}px`
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, actualBoundingBoxAscent: tall } = pen.measureText(tag)
    return { left, reach: left + right, tall }
  }
  const trial = measure(100)
  const size = 100 * Math.min((width - MARGIN * 2) / trial.reach, TAG.tallest / trial.tall)
  const { left, reach, tall } = measure(size)
  pen.fillStyle = RED
  pen.fillText(tag, (width - reach) / 2 + left, TAG.top + tall)
}

/** Writes one piece of text and returns where it ends. Squeezes it a little if it needs more than `room`. */
function write(pen: Pen, text: string, x: number, y: number, font: string, tight = 0, room?: number): number {
  pen.font = font
  pen.letterSpacing = `${tight}px`
  pen.fillText(text, x, y, room)
  return x + pen.measureText(text).width
}

function drawNumbers(pen: Pen, { place, ordinal: nth, time }: Words): void {
  const base = pen.canvas.height - 116
  pen.fillStyle = INK
  const afterPlace = write(pen, place, MARGIN - 6, base, heavy(236), -12)
  const afterOrdinal = write(pen, nth, afterPlace + 14, base - 113, heavy(76), -3)
  const start = afterOrdinal + 34
  // Not every browser can set letters this close together, and the rank needs its place.
  write(pen, time, start, base, heavy(116), -2, pen.canvas.width - RANK.right - RANK.radius - 22 - start)
}

/** The small print is too small for worn ink. */
function drawSmall(pen: Pen, { day, facts, verdict: said }: Words): void {
  const { width, height } = pen.canvas
  pen.fillStyle = INK
  write(pen, NAME.toUpperCase(), MARGIN, 72, heavy(38), -1)
  pen.font = typed(36)
  pen.letterSpacing = '0px'
  write(pen, day, width - MARGIN - pen.measureText(day).width, 70, typed(36))
  write(pen, facts.join('  /  '), MARGIN, height - 66, typed(36))
  write(pen, said, MARGIN, height - 24, typed(36))
}

/** A round rubber stamp, half on the photo. */
function drawRank(pen: Pen, rank: string): void {
  pen.save()
  pen.translate(pen.canvas.width - RANK.right, PHOTO.to + 84)
  pen.rotate(0.16)
  pen.fillStyle = pen.strokeStyle = STAMP
  pen.lineWidth = 17
  pen.beginPath()
  pen.arc(0, 0, RANK.radius, 0, Math.PI * 2)
  pen.stroke()
  pen.font = heavy(136)
  pen.letterSpacing = '0px'
  pen.textAlign = 'center'
  pen.fillText(rank, 0, 49)
  pen.restore()
}
