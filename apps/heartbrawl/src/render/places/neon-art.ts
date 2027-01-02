import { FONT } from '../../font'
import type { NeonHue } from './neon-tubes'

/** Neon signs: letters and drawings bent out of glass tubes, on a dark board. */

type Painter = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

const INK = '#0d0a14'
/** The colours of `NEON`, written the way a canvas wants them. */
const GLASS: Record<NeonHue, string> = { pink: '#ff4fad', cyan: '#3fd4ff', violet: '#ac70ff', amber: '#ffb54f', mint: '#4fffba', red: '#ff5a4f' }

/** Draws the same lines three times: a soft glow, the coloured glass, and the white heart of the tube. */
function tube(ctx: CanvasRenderingContext2D, hue: NeonHue, thick: number, draw: () => void): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = GLASS[hue]
  ctx.shadowColor = GLASS[hue]
  ctx.shadowBlur = thick * 2.6
  ctx.lineWidth = thick
  draw()
  ctx.shadowBlur = 0
  ctx.strokeStyle = '#fff4fa'
  ctx.globalAlpha = 0.85
  ctx.lineWidth = thick * 0.34
  draw()
  ctx.globalAlpha = 1
}

function board(ctx: CanvasRenderingContext2D, w: number, h: number, hue: NeonHue, round: number): void {
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, w, h)
  const gap = 13
  tube(ctx, hue, 6, () => {
    ctx.beginPath()
    ctx.roundRect(gap, gap, w - gap * 2, h - gap * 2, round)
    ctx.stroke()
  })
}

/** A tall sign that sticks out over the street, with its letters under each other. */
const blade = (word: string, letters: NeonHue, frame: NeonHue): Painter => (ctx, w, h) => {
  board(ctx, w, h, frame, 26)
  const step = (h - 56) / word.length
  const size = Math.min(step * 1.12, w * 0.98)
  ctx.font = `800 ${size}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  tube(ctx, letters, 9, () => [...word].forEach((letter, i) => ctx.strokeText(letter, w / 2, 28 + step * (i + 0.54))))
}

/** A round thing on an arm, for places that are easier drawn than written. */
const icon = (lines: NeonHue, frame: NeonHue, draw: (ctx: CanvasRenderingContext2D) => void): Painter => (ctx, w, h) => {
  board(ctx, w, h, frame, w * 0.46)
  ctx.translate(w / 2, h / 2)
  tube(ctx, lines, 8, () => {
    ctx.beginPath()
    draw(ctx)
    ctx.stroke()
  })
}

const moth = (ctx: CanvasRenderingContext2D) => {
  for (const side of [-1, 1]) {
    ctx.moveTo(0, -18)
    ctx.bezierCurveTo(side * 26, -66, side * 78, -64, side * 80, -36)
    ctx.bezierCurveTo(side * 80, -8, side * 40, 4, 0, 6)
    ctx.moveTo(0, 6)
    ctx.bezierCurveTo(side * 34, 10, side * 58, 34, side * 40, 58)
    ctx.bezierCurveTo(side * 22, 66, side * 6, 40, 0, 26)
    ctx.moveTo(side * 4, -34)
    ctx.quadraticCurveTo(side * 10, -58, side * 26, -76)
  }
  ctx.moveTo(0, -34)
  ctx.lineTo(0, 44)
}

const bolt = (ctx: CanvasRenderingContext2D) => {
  const points = [[14, -78], [-40, 10], [-6, 10], [-18, 78], [42, -18], [6, -18], [14, -78]]
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
}

const bowl = (ctx: CanvasRenderingContext2D) => {
  ctx.moveTo(-70, 4)
  ctx.lineTo(70, 4)
  ctx.bezierCurveTo(66, 48, 34, 62, 26, 62)
  ctx.lineTo(-26, 62)
  ctx.bezierCurveTo(-34, 62, -66, 48, -70, 4)
  for (const x of [-32, 0, 32]) {
    ctx.moveTo(x, -16)
    ctx.bezierCurveTo(x - 20, -34, x + 20, -48, x, -68)
  }
}

const eye = (ctx: CanvasRenderingContext2D) => {
  ctx.moveTo(-78, 0)
  ctx.quadraticCurveTo(0, -84, 78, 0)
  ctx.quadraticCurveTo(0, 84, -78, 0)
  ctx.moveTo(28, 0)
  ctx.arc(0, 0, 28, 0, Math.PI * 2)
  ctx.moveTo(6, 0)
  ctx.arc(0, 0, 6, 0, Math.PI * 2)
}

const moon = (ctx: CanvasRenderingContext2D) => {
  ctx.moveTo(22, -66)
  ctx.arc(-4, 0, 70, -1.18, 1.18, true)
  ctx.arc(34, 0, 67, 1.72, -1.72)
  for (const [x, y, r] of [[36, -14, 18], [58, 30, 10]]) {
    ctx.moveTo(x, y - r)
    ctx.lineTo(x, y + r)
    ctx.moveTo(x - r, y)
    ctx.lineTo(x + r, y)
  }
}

const dice = (ctx: CanvasRenderingContext2D) => {
  ctx.roundRect(-56, -56, 112, 112, 18)
  for (const [x, y] of [[-28, -28], [28, -28], [0, 0], [-28, 28], [28, 28]]) {
    ctx.moveTo(x + 7, y)
    ctx.arc(x, y, 7, 0, Math.PI * 2)
  }
}

const wayIn = (ctx: CanvasRenderingContext2D) => {
  for (const y of [-44, -4, 36]) {
    ctx.moveTo(-46, y - 18)
    ctx.lineTo(0, y + 22)
    ctx.lineTo(46, y - 18)
  }
}

const BLADE = [170, 640] as const
const ICON = [254, 254] as const

/** Every one of these places is made up. */
export const NEON_SIGNS = {
  bladeVelvet: { size: BLADE, paint: blade('VELVET', 'pink', 'violet') },
  bladeArcade: { size: BLADE, paint: blade('ARCADE', 'cyan', 'pink') },
  bladeTattoo: { size: BLADE, paint: blade('TATTOO', 'red', 'amber') },
  bladeHotel: { size: BLADE, paint: blade('HOTEL', 'amber', 'red') },
  bladeComet: { size: BLADE, paint: blade('COMET', 'mint', 'cyan') },
  bladeNoodle: { size: BLADE, paint: blade('NOODLE', 'amber', 'mint') },
  bladeNoSleep: { size: BLADE, paint: blade('NO SLEEP', 'cyan', 'cyan') },
  bladeStatic: { size: BLADE, paint: blade('STATIC', 'violet', 'cyan') },
  bladeRepairs: { size: BLADE, paint: blade('REPAIRS', 'mint', 'amber') },
  bladeVinyl: { size: BLADE, paint: blade('VINYL', 'pink', 'pink') },
  iconMoth: { size: ICON, paint: icon('amber', 'red', moth) },
  iconBolt: { size: ICON, paint: icon('amber', 'cyan', bolt) },
  iconBowl: { size: ICON, paint: icon('red', 'amber', bowl) },
  iconEye: { size: ICON, paint: icon('cyan', 'violet', eye) },
  iconMoon: { size: ICON, paint: icon('violet', 'pink', moon) },
  iconDice: { size: ICON, paint: icon('mint', 'pink', dice) },
  iconWayIn: { size: ICON, paint: icon('pink', 'mint', wayIn) },
} as const

/** What each sign throws on the street. */
export const BLADES = {
  bladeVelvet: 'pink', bladeArcade: 'cyan', bladeTattoo: 'red', bladeHotel: 'amber', bladeComet: 'mint', bladeNoodle: 'amber', bladeNoSleep: 'cyan',
  bladeStatic: 'violet', bladeRepairs: 'mint', bladeVinyl: 'pink',
} as const satisfies Partial<Record<keyof typeof NEON_SIGNS, NeonHue>>

export const ICONS = {
  iconMoth: 'amber', iconBolt: 'cyan', iconBowl: 'red', iconEye: 'cyan', iconMoon: 'violet', iconDice: 'mint', iconWayIn: 'pink',
} as const satisfies Partial<Record<keyof typeof NEON_SIGNS, NeonHue>>
