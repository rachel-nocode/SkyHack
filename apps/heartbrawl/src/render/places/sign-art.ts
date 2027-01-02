import { FONT } from '../../font'
import { NAME } from '../../name'
import { NEON_SIGNS } from './neon-art'

/** What is painted on the signs. Lettering uses the same highway typeface as the rest of the interface. */

type Painter = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

const NAVY = '#12263f'
const WHITE = '#f4f7fa'
const AMBER = '#ffb52e'
const CORAL = '#ff6b3d'
const INK = '#10151c'

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function write(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string,
  { align = 'left', weight = 800, maxWidth }: { align?: CanvasTextAlign; weight?: number; maxWidth?: number } = {},
): void {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(text, x, y, maxWidth)
}

/** A straight-on arrow like the ones above motorway lanes. */
function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, turn = 0): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.lineTo(size * 0.72, -size * 0.18)
  ctx.lineTo(size * 0.24, -size * 0.3)
  ctx.lineTo(size * 0.24, size)
  ctx.lineTo(-size * 0.24, size)
  ctx.lineTo(-size * 0.24, -size * 0.3)
  ctx.lineTo(-size * 0.72, -size * 0.18)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

const guide = (title: string, note: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = NAVY
  ctx.fillRect(0, 0, w, h)
  ctx.lineWidth = h * 0.035
  ctx.strokeStyle = WHITE
  rounded(ctx, h * 0.06, h * 0.06, w - h * 0.12, h * 0.88, h * 0.1)
  ctx.stroke()
  write(ctx, title, h * 0.2, h * 0.38, h * 0.42, WHITE, { maxWidth: w - h * 1.05 })
  write(ctx, note, h * 0.2, h * 0.73, h * 0.22, AMBER, { weight: 600, maxWidth: w - h * 1.05 })
  arrow(ctx, w - h * 0.42, h * 0.5, h * 0.28, WHITE)
}

const warning = (title: string, note: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = AMBER
  ctx.fillRect(0, 0, w, h)
  ctx.lineWidth = h * 0.05
  ctx.strokeStyle = INK
  rounded(ctx, h * 0.07, h * 0.07, w - h * 0.14, h * 0.86, h * 0.08)
  ctx.stroke()
  write(ctx, title, w / 2, h * 0.41, h * 0.5, INK, { align: 'center', maxWidth: w * 0.88 })
  write(ctx, note, w / 2, h * 0.77, h * 0.2, INK, { align: 'center', weight: 600, maxWidth: w * 0.88 })
}

/** Glowing boards on towers and airships. All of these companies are made up. */
const board = (background: [string, string], title: string, note: string, tone = WHITE): Painter => (ctx, w, h) => {
  const wash = ctx.createLinearGradient(0, 0, w, h)
  wash.addColorStop(0, background[0])
  wash.addColorStop(1, background[1])
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, w, h)
  write(ctx, title, w * 0.06, h * 0.42, h * 0.5, tone, { maxWidth: w * 0.88 })
  write(ctx, note, w * 0.065, h * 0.8, h * 0.17, tone, { weight: 600, maxWidth: w * 0.86 })
}

const gate = (text: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, w, h)
  const cells = Math.round(w / (h / 4))
  const size = w / cells
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const edge = Math.min(col, cells - 1 - col)
      if ((row + col) % 2 || edge > 4) continue
      ctx.fillStyle = WHITE
      ctx.globalAlpha = 1 - edge * 0.2
      ctx.fillRect(col * size, row * (h / 4), size, h / 4)
    }
  }
  ctx.globalAlpha = 1
  write(ctx, text, w / 2, h * 0.53, h * 0.84, CORAL, { align: 'center' })
}

/** Over the gates between the areas. The gang takes its toll at every one of them. */
const tollgate = (text: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, w, h)
  const band = h * 1.5
  for (const left of [0, w - band]) {
    ctx.save()
    rounded(ctx, left, 0, band, h, 0)
    ctx.clip()
    ctx.fillStyle = AMBER
    for (let x = -h; x < band + h; x += h * 0.62) {
      ctx.beginPath()
      ctx.moveTo(left + x, h)
      ctx.lineTo(left + x + h * 0.31, h)
      ctx.lineTo(left + x + h * 0.31 + h * 0.6, 0)
      ctx.lineTo(left + x + h * 0.6, 0)
      ctx.fill()
    }
    ctx.restore()
  }
  write(ctx, text, w / 2, h * 0.54, h * 0.86, WHITE, { align: 'center', maxWidth: w - band * 2.4 })
}

const nameplate = (text: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = '#1a1613'
  ctx.fillRect(0, 0, w, h)
  write(ctx, text, w / 2, h * 0.54, h * 0.9, '#ffe2b0', { align: 'center' })
}

/** Letters full of light. */
const beacon = (text: string, tone: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = '#1a0a0c'
  ctx.fillRect(0, 0, w, h)
  ctx.shadowColor = tone
  ctx.shadowBlur = h * 0.14
  write(ctx, text, w / 2, h * 0.54, h * 0.82, tone, { align: 'center', maxWidth: w * 0.94 })
}

const route: Painter = (ctx, w, h) => {
  ctx.fillStyle = CORAL
  ctx.fillRect(0, 0, w, h)
  ctx.lineWidth = h * 0.05
  ctx.strokeStyle = WHITE
  rounded(ctx, h * 0.07, h * 0.07, w - h * 0.14, h * 0.86, h * 0.16)
  ctx.stroke()
  write(ctx, 'SKYLINE', w / 2, h * 0.27, h * 0.22, WHITE, { align: 'center' })
  write(ctx, '9', w / 2, h * 0.64, h * 0.62, WHITE, { align: 'center' })
}

export const SIGNS = {
  ...NEON_SIGNS,
  route: { size: [188, 188], paint: route },
  golden: { size: [660, 188], paint: guide('GOLDEN MILE', 'All lanes. No limits.') },
  atrium: { size: [660, 188], paint: guide('THE ATRIUM', 'Through the building') },
  thunderhead: { size: [660, 188], paint: guide('THUNDERHEAD', 'Road enters cloud') },
  afterdark: { size: [660, 188], paint: guide('AFTERDARK', 'City centre and finish') },
  rustworks: { size: [660, 188], paint: guide('RUSTWORKS', 'Heavy loads only') },
  neon: { size: [660, 188], paint: guide('NEON QUARTER', 'Narrow streets') },
  dawn: { size: [660, 188], paint: guide('FIRST LIGHT', 'Hospital, over the bridge') },
  storm: { size: [660, 188], paint: warning('STORM AHEAD', 'Road drops into the cloud') },
  hotMetal: { size: [660, 188], paint: warning('HOT METAL', 'Do not stop in the foundry') },
  bridgeOut: { size: [660, 188], paint: warning('BRIDGE OUT', 'Go faster') },
  finish: { size: [1800, 220], paint: gate('FINISH') },
  start: { size: [1800, 220], paint: gate(NAME.toUpperCase()) },
  tollHome: { size: [1800, 220], paint: tollgate('THE TOLL') },
  tollGolden: { size: [1800, 220], paint: tollgate('GOLDEN MILE') },
  tollThunderhead: { size: [1800, 220], paint: tollgate('THUNDERHEAD') },
  tollRustworks: { size: [1800, 220], paint: tollgate('RUSTWORKS') },
  tollNeon: { size: [1800, 220], paint: tollgate('NEON QUARTER') },
  tollDawn: { size: [1800, 220], paint: tollgate('FIRST LIGHT') },
  hospital: { size: [1800, 220], paint: nameplate('FIRST LIGHT HOSPITAL') },
  emergency: { size: [900, 160], paint: beacon('EMERGENCY', '#ff4a4a') },
  atriumName: { size: [900, 120], paint: nameplate('THE ATRIUM') },
  foundryName: { size: [1100, 120], paint: nameplate('THE FOUNDRY') },
  boardGravity: { size: [668, 254], paint: board(['#0f4c5c', '#1b9aaa'], 'GRAVITY', 'INSURANCE. We cover falls over 1,000 ft') },
  boardTow: { size: [668, 254], paint: board(['#ffb703', '#fb5607'], 'MOTH & SONS', 'Towing. Salvage. No questions.', INK) },
  boardHotel: { size: [668, 254], paint: board(['#3d1e6d', '#d6336c'], 'SLEEP HIGH', 'Hotel rooms from floor 90 up') },
  boardTool: { size: [668, 254], paint: board(['#d7263d', '#7a0c1c'], 'BIG SLEDGE', 'Hand tools that hit different') },
  boardRadio: { size: [668, 254], paint: board(['#101820', '#24405a'], '99.9 STATIC', 'Loud all night', '#7ce7ff') },
  boardNoodle: { size: [668, 254], paint: board(['#fff3d6', '#ffd08a'], 'LONG NOODLE', 'Open until the storm clears', '#b3261e') },
} as const satisfies Record<string, { size: readonly [number, number]; paint: Painter }>

export type SignId = keyof typeof SIGNS
