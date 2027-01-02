import { FONT } from '../../font'
import { TAU } from '../../sim/math'
import { Rng } from '../../sim/rng'
import { Painted } from './painted'

/** What there is to see through the windows of a narrow street: shops, homes, and the pictures on the big screens. */

/** Metres that one picture shows. */
export const ROOM = { wide: 5.4, tall: 4.7 } as const
const COLUMNS = 4
const PICTURE = { width: 384, height: 336 } as const
const NAME = { width: 384, height: 64 } as const
const SCALE = PICTURE.width / ROOM.wide
const INK = '#120a18'

/** Paints in metres, from the floor up. */
class Brush {
  readonly ctx: CanvasRenderingContext2D
  readonly rng: Rng

  constructor(ctx: CanvasRenderingContext2D, rng: Rng) {
    this.ctx = ctx
    this.rng = rng
  }

  /** Fills the room, lighter under the lamps than on the floor. */
  wall(high: string, low: string): void {
    const wash = this.ctx.createLinearGradient(0, ROOM.tall, 0, 0)
    wash.addColorStop(0, high)
    wash.addColorStop(1, low)
    this.ctx.fillStyle = wash
    this.ctx.fillRect(0, 0, ROOM.wide, ROOM.tall)
  }

  box(x: number, y: number, wide: number, tall: number, color: string): void {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, wide, tall)
  }

  ball(x: number, y: number, radius: number, color: string): void {
    this.ctx.fillStyle = color
    this.ctx.beginPath()
    this.ctx.arc(x, y, radius, 0, TAU)
    this.ctx.fill()
  }

  ring(x: number, y: number, radius: number, thick: number, color: string): void {
    this.ctx.strokeStyle = color
    this.ctx.lineWidth = thick
    this.ctx.beginPath()
    this.ctx.arc(x, y, radius, 0, TAU)
    this.ctx.stroke()
  }

  /** Light that spreads over whatever is there already. */
  glow(x: number, y: number, radius: number, color: string): void {
    const { ctx } = this
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, color)
    light.addColorStop(1, 'transparent')
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = light
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    ctx.globalCompositeOperation = 'source-over'
  }

  /** Things of all sizes next to each other on a board, with a lamp above them. */
  shelf(x: number, y: number, wide: number, tall: number, colors: readonly string[], [thin, thick]: readonly [number, number] = [0.08, 0.26]): void {
    const { rng } = this
    for (let at = x; at < x + wide - thin;) {
      const size = Math.min(rng.range(thin, thick), x + wide - at)
      this.box(at, y, size * 0.92, tall * rng.range(0.55, 0.94), rng.pick(colors))
      at += size
    }
    this.box(x, y - 0.05, wide, 0.07, '#2b1a24')
    this.box(x, y + tall * 0.95, wide, 0.03, '#fff3dd')
  }

  /** Cuts something out of the light: whoever and whatever stands right behind the glass. */
  near(draw: (ctx: CanvasRenderingContext2D) => void): void {
    const { ctx } = this
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = 0.5
    ctx.fillStyle = '#000'
    ctx.beginPath()
    draw(ctx)
    ctx.fill()
    ctx.restore()
  }

  stands(x: number, tall = 1.75, lean = 0): void {
    this.near((ctx) => {
      const top = x + lean
      ctx.arc(top, tall - 0.13, 0.125, 0, TAU, true)
      ctx.moveTo(top - 0.07, tall - 0.22)
      ctx.quadraticCurveTo(top - 0.24, tall - 0.27, top - 0.26, tall - 0.42)
      const right: ReadonlyArray<readonly [number, number]> = [[0.31, tall * 0.55], [0.22, tall * 0.5], [0.25, tall * 0.42], [0.19, 0], [0.05, 0], [0, tall * 0.38]]
      for (const [out, y] of right) ctx.lineTo(x - out, y)
      for (const [out, y] of right.toReversed()) ctx.lineTo(x + out, y)
      ctx.lineTo(top + 0.26, tall - 0.42)
      ctx.quadraticCurveTo(top + 0.24, tall - 0.27, top + 0.07, tall - 0.22)
    })
  }

  /** On a stool, seen from behind. */
  sits(x: number, high = 0.75): void {
    this.near((ctx) => {
      ctx.arc(x, high + 0.78, 0.125, 0, TAU, true)
      ctx.moveTo(x - 0.06, high + 0.68)
      ctx.quadraticCurveTo(x - 0.27, high + 0.62, x - 0.27, high + 0.4)
      ctx.lineTo(x - 0.2, high)
      ctx.lineTo(x - 0.05, high - 0.06)
      ctx.lineTo(x - 0.05, 0)
      ctx.lineTo(x + 0.05, 0)
      ctx.lineTo(x + 0.05, high - 0.06)
      ctx.lineTo(x + 0.2, high)
      ctx.lineTo(x + 0.27, high + 0.4)
      ctx.quadraticCurveTo(x + 0.27, high + 0.62, x + 0.06, high + 0.68)
    })
  }

  /** Letters the right way up, although everything else is painted from the floor up. */
  write(text: string, x: number, y: number, size: number, color: string, wide = ROOM.wide * 0.92): void {
    const { ctx } = this
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1 / SCALE, -1 / SCALE)
    ctx.font = `800 ${size * SCALE}px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(text, 0, 0, wide * SCALE)
    ctx.restore()
  }
}

type Painter = (b: Brush) => void

const noodles: Painter = (b) => {
  b.wall('#ffa14f', '#5a1712')
  for (let x = 0.15; x < ROOM.wide; x += 0.45) b.box(x, 1, 0.3, 2.9, '#b04a24')
  for (let i = 0; i < 5; i += 1) {
    b.box(0.35 + i * 0.97, 2.75, 0.76, 0.8, '#ffe9c0')
    for (let line = 0; line < 4; line += 1) b.box(0.44 + i * 0.97, 2.87 + line * 0.17, 0.35 + b.rng.next() * 0.24, 0.06, '#c23a2a')
  }
  b.shelf(0.2, 1.75, 5, 0.6, ['#fff1d8', '#ffce7a', '#e8542f', '#7a2b1c', '#f7b15a'], [0.12, 0.34])
  b.box(0, 0, ROOM.wide, 1.08, '#4a1310')
  b.box(0, 1.02, ROOM.wide, 0.1, '#ffb05c')
  for (let i = 0; i < 6; i += 1) {
    b.glow(0.45 + i * 0.9, 4.05, 0.7, 'rgba(255, 70, 40, 0.75)')
    b.ball(0.45 + i * 0.9, 4.05, 0.26, '#ff5a3c')
    b.ball(0.45 + i * 0.9, 4.02, 0.14, '#ffd9a8')
  }
  b.glow(2.7, 1.9, 1.5, 'rgba(255, 220, 180, 0.35)')
  for (const x of [0.9, 1.75, 3.6]) b.sits(x)
  b.stands(4.8, 1.8, -0.06)
}

const arcade: Painter = (b) => {
  b.wall('#7a2bd6', '#12082e')
  for (let i = 0; i < 6; i += 1) {
    const [x, tone] = [0.08 + i * 0.89, b.rng.pick(['#36e0ff', '#ff4fc0', '#7dff9a', '#ffd34f'])]
    b.box(x, 0, 0.8, 2.25, '#1c0f3d')
    b.box(x + 0.05, 1.85, 0.7, 0.34, tone)
    b.box(x + 0.1, 1.02, 0.6, 0.66, '#0b1030')
    for (let row = 0; row < 5; row += 1) b.box(x + 0.14 + b.rng.next() * 0.3, 1.08 + row * 0.12, 0.1 + b.rng.next() * 0.16, 0.08, b.rng.pick([tone, '#ffffff', '#ff7a4f']))
    b.box(x + 0.06, 0.82, 0.68, 0.1, tone)
    b.glow(x + 0.4, 1.4, 0.8, `${tone}66`)
  }
  for (const [y, tone] of [[2.7, '#36e0ff'], [3.1, '#ff4fc0'], [3.5, '#ffd34f']] as const) b.box(0, y, ROOM.wide, 0.08, tone)
  for (let i = 0; i < 9; i += 1) b.ball(0.3 + i * 0.6, 4.1, 0.1, i % 2 ? '#ff9ae0' : '#9af0ff')
  b.stands(1.4, 1.7)
  b.stands(3.9, 1.6, 0.05)
}

const records: Painter = (b) => {
  b.wall('#ffd9a0', '#3a2240')
  const inks = ['#ff5a4f', '#ffb54f', '#2fb6a8', '#24324f', '#f4ede0', '#a4327a', '#3f79d6', '#f2d13f']
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 9; col += 1) {
    const [x, y] = [0.16 + col * 0.58, 1.62 + row * 0.62]
    b.box(x, y, 0.5, 0.5, b.rng.pick(inks))
    if (b.rng.chance(0.5)) b.ball(x + 0.25, y + 0.25, b.rng.range(0.08, 0.2), b.rng.pick(inks))
    else b.box(x + 0.06, y + b.rng.range(0.05, 0.3), 0.38, 0.1, b.rng.pick(inks))
  }
  b.box(0, 0, ROOM.wide, 0.85, '#5b3324')
  b.shelf(0.1, 0.85, 5.2, 0.42, inks, [0.03, 0.07])
  for (let i = 0; i < 4; i += 1) b.glow(0.7 + i * 1.35, 4.5, 1.5, 'rgba(255, 214, 150, 0.4)')
  b.stands(2.2, 1.8, 0.08)
  b.near((ctx) => ctx.rect(3.4, 0, 1.6, 0.95))
}

const laundry: Painter = (b) => {
  b.wall('#a6e6ee', '#1f6f86')
  for (let row = 0; row < 2; row += 1) for (let col = 0; col < 5; col += 1) {
    const [x, y] = [0.12 + col * 1.05, 0.15 + row * 1.12]
    b.box(x, y, 0.98, 1.04, '#c4e6ea')
    b.box(x + 0.08, y + 0.86, 0.82, 0.12, '#7fd4e0')
    b.ball(x + 0.49, y + 0.42, 0.36, '#5aa7b8')
    b.ball(x + 0.49, y + 0.42, 0.28, '#17313f')
    b.ball(x + 0.42 + b.rng.next() * 0.14, y + 0.34, 0.16, b.rng.pick(['#ff7ab8', '#ffd36a', '#8fb7ff', '#f2f7ff']))
  }
  b.box(0.1, 2.75, 5.2, 0.5, '#2bc4d8')
  b.box(0.1, 3.85, 5.2, 0.14, '#ffffff')
  b.glow(2.7, 3.9, 1.7, 'rgba(210, 250, 255, 0.35)')
  b.sits(1.2, 0.5)
  b.stands(4.2, 1.72)
}

const flowers: Painter = (b) => {
  b.wall('#ffe0b8', '#23402f')
  const petals = ['#ff5aa0', '#ff8a5a', '#ffd84f', '#ffffff', '#c86bff', '#ff3f5f']
  for (let row = 0; row < 3; row += 1) {
    const y = 0.35 + row * 1.05
    b.box(0, y - 0.35, ROOM.wide, 0.35, '#5a3c28')
    for (let col = 0; col < 7; col += 1) {
      const [x, tone] = [0.4 + col * 0.77, b.rng.pick(petals)]
      b.box(x - 0.2, y - 0.25, 0.4, 0.36, '#8f9aa6')
      for (let i = 0; i < 12; i += 1) b.ball(x + b.rng.range(-0.32, 0.32), y + b.rng.range(0.1, 0.45), 0.1, '#2f7a45')
      for (let i = 0; i < 12; i += 1) b.ball(x + b.rng.range(-0.32, 0.32), y + b.rng.range(0.2, 0.6), b.rng.range(0.05, 0.1), tone)
    }
  }
  for (let i = 0; i < 26; i += 1) b.ball(b.rng.range(0, ROOM.wide), b.rng.range(3.8, 4.7), b.rng.range(0.1, 0.24), b.rng.pick(['#2f7a45', '#3f9a58', '#215a36']))
  for (let i = 0; i < 5; i += 1) {
    b.glow(0.6 + i * 1.05, 3.6, 0.8, 'rgba(255, 210, 140, 0.7)')
    b.ball(0.6 + i * 1.05, 3.6, 0.08, '#fff6df')
  }
  b.stands(4.4, 1.65)
  b.near((ctx) => { for (const [x, y, r] of [[0.5, 0.5, 0.5], [1.05, 0.35, 0.4], [0.2, 0.9, 0.35]]) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU) } })
}

const ink: Painter = (b) => {
  b.wall('#ff5a4f', '#2a0712')
  for (let i = 0; i < 9; i += 1) {
    const [x, y] = [0.25 + (i % 5) * 1.03, 1.9 + Math.floor(i / 5) * 1.05]
    b.box(x, y, 0.72, 0.85, '#f7e8d8')
    b.ring(x + 0.36, y + 0.45, b.rng.range(0.12, 0.24), 0.07, '#3a1020')
    b.box(x + 0.33, y + 0.12, 0.07, 0.6, '#3a1020')
  }
  b.box(1.5, 0.75, 2.4, 1, '#ffd9c0')
  for (let i = 0; i < 9; i += 1) {
    b.ball(1.5 + i * 0.3, 1.8, 0.07, '#fff8ea')
    b.ball(1.5 + i * 0.3, 0.72, 0.07, '#fff8ea')
  }
  b.glow(2.7, 1.3, 1.8, 'rgba(255, 200, 160, 0.6)')
  b.box(0, 0, ROOM.wide, 0.3, '#3a0d18')
  b.near((ctx) => { ctx.rect(2.1, 0.45, 1.3, 0.2); ctx.rect(3.2, 0.5, 0.2, 0.95); ctx.rect(2.65, 0, 0.16, 0.5) })
  b.stands(1.5, 1.78, 0.12)
}

const parts: Painter = (b) => {
  b.wall('#ffc26a', '#2b1c14')
  b.box(0.2, 1.3, 5, 2.4, '#7a5a35')
  for (let i = 0; i < 4; i += 1) {
    b.ring(0.75 + i * 1.3, 3.35, 0.42, 0.13, '#1c1512')
    b.ring(0.75 + i * 1.3, 3.35, 0.12, 0.08, '#e8e0d4')
  }
  for (let i = 0; i < 22; i += 1) b.box(0.35 + (i % 11) * 0.45, 1.5 + Math.floor(i / 11) * 0.7, b.rng.range(0.06, 0.14), b.rng.range(0.25, 0.55), b.rng.pick(['#e8e0d4', '#ff6b3d', '#c9c2b8', '#3fb6d4']))
  b.shelf(0.1, 0.8, 5.2, 0.4, ['#ff6b3d', '#c9c2b8', '#3f6f8f', '#e0b33f'], [0.2, 0.5])
  b.glow(2.7, 4.2, 2.6, 'rgba(255, 210, 130, 0.6)')
  b.near((ctx) => {
    for (const x of [1.3, 2.9]) { ctx.moveTo(x + 0.36, 0.36); ctx.arc(x, 0.36, 0.36, 0, TAU) }
    ctx.moveTo(1.2, 0.5)
    for (const [x, y] of [[1.5, 0.95], [1.25, 1.15], [1.5, 1.2], [1.9, 1], [2.4, 0.98], [2.95, 1.12], [2.8, 0.85], [2.5, 0.4], [1.7, 0.4]]) ctx.lineTo(x, y)
  })
  b.stands(4.3, 1.8)
}

const corner: Painter = (b) => {
  b.wall('#c9e8c4', '#3f6f5a')
  const packs = ['#ff4f5e', '#ffb02e', '#35c27a', '#2f8fe0', '#ffffff', '#b04fd6', '#ffe14f', '#ff7a2e']
  for (let row = 0; row < 5; row += 1) b.shelf(0.1, 0.2 + row * 0.68, 3.7, 0.58, packs)
  b.box(4, 0, 1.3, 3.5, '#a9dcec')
  for (let row = 0; row < 5; row += 1) b.shelf(4.08, 0.25 + row * 0.64, 1.14, 0.5, ['#2f8fe0', '#ff4f5e', '#35c27a', '#ffb02e'], [0.1, 0.13])
  b.glow(4.65, 1.8, 1.4, 'rgba(170, 235, 255, 0.35)')
  b.box(0.2, 4.1, 5, 0.14, '#ffffff')
  b.stands(2.6, 1.74)
  b.near((ctx) => { ctx.rect(0, 0, 0.7, 0.9); ctx.rect(0.1, 0.9, 0.5, 0.4) })
}

const lounge: Painter = (b) => {
  b.wall('#ffd9ae', '#8f5a3a')
  for (const [x, y, w, h] of [[0.6, 2.6, 0.9, 1.1], [1.8, 2.9, 0.7, 0.7], [2.8, 2.7, 1.1, 0.8]]) {
    b.box(x, y, w, h, '#5a3524')
    b.box(x + 0.08, y + 0.08, w - 0.16, h - 0.16, b.rng.pick(['#c9753f', '#5f8f8a', '#e8d2a8']))
  }
  b.box(0.4, 0.3, 2.9, 0.75, '#7a3b32')
  b.box(0.4, 0.8, 2.9, 0.7, '#9a4d40')
  b.box(4.45, 0, 0.1, 2.2, '#4a2c20')
  b.glow(4.5, 2.5, 2, 'rgba(255, 220, 150, 0.9)')
  b.box(4.15, 2.2, 0.7, 0.6, '#fff3cf')
  b.near((ctx) => { ctx.rect(0, 0, 0.5, ROOM.tall); ctx.rect(4.95, 0, 0.45, ROOM.tall) })
}

const kitchen: Painter = (b) => {
  b.wall('#fff0d0', '#a88f6a')
  for (let i = 0; i < 5; i += 1) b.box(0.2 + i * 1.02, 2.9, 0.94, 1.1, i === 2 ? '#7a6a52' : '#c98f5a')
  b.shelf(0.3, 2.05, 4.8, 0.5, ['#ffffff', '#5f9a8f', '#d6603f', '#e8c46a'], [0.14, 0.3])
  b.box(0, 0, ROOM.wide, 1.2, '#b87a48')
  b.box(0, 1.15, ROOM.wide, 0.1, '#fff6e0')
  b.glow(2.7, 3.4, 1.9, 'rgba(255, 235, 190, 0.8)')
  b.ball(2.7, 3.5, 0.24, '#ffffff')
  b.stands(1.7, 1.75, 0.06)
  b.stands(3.7, 1.62)
}

const telly: Painter = (b) => {
  b.wall('#4f6fae', '#10182e')
  b.glow(2.7, 1.9, 2.8, 'rgba(120, 180, 255, 0.8)')
  b.box(1.5, 1.1, 2.4, 1.45, '#e8f6ff')
  b.box(1.65, 1.25, 2.1, 0.5, '#5fb0ff')
  b.box(2, 1.7, 0.5, 0.6, '#ff9a6a')
  b.box(0.2, 2.9, 0.8, 1, '#33508a')
  b.near((ctx) => { ctx.rect(0.9, 0, 3.4, 0.8) })
  b.sits(2, 0.35)
  b.sits(3.1, 0.3)
}

const desks: Painter = (b) => {
  b.wall('#eaf6ff', '#7d93a8')
  for (let i = 0; i < 3; i += 1) b.box(0.3 + i * 1.75, 4.15, 1.3, 0.2, '#ffffff')
  b.shelf(0.2, 2.6, 5, 0.6, ['#3f5f8a', '#d6e2ea', '#8a4f4f', '#5f7a6a'], [0.06, 0.2])
  for (let i = 0; i < 4; i += 1) {
    b.box(0.25 + i * 1.3, 1.15, 0.9, 0.6, '#1f3146')
    b.box(0.3 + i * 1.3, 1.2, 0.8, 0.5, b.rng.pick(['#8fe0ff', '#c8f0ff', '#ffe0a8']))
  }
  b.box(0, 0.85, ROOM.wide, 0.14, '#dfe8ee')
  b.box(0, 0, ROOM.wide, 0.85, '#51647a')
  b.sits(1.4, 0.6)
  b.near((ctx) => { for (let y = 3.5; y < ROOM.tall; y += 0.24) ctx.rect(0, y, ROOM.wide, 0.13) })
}

/** The gang shows the whole quarter who they are looking for. */
const wanted: Painter = (b) => {
  const { ctx } = b
  b.wall('#ff2f5a', '#5a0526')
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = 'rgba(255, 150, 120, 0.16)'
    ctx.beginPath()
    ctx.moveTo(2.7, 2)
    ctx.arc(2.7, 2, 4.5, (i / 12) * TAU, ((i + 0.5) / 12) * TAU)
    ctx.fill()
  }
  b.box(0, 3.55, ROOM.wide, 1, '#fff2e4')
  b.write('WANTED', 2.7, 4.02, 1.18, '#b0062f')
  // A helmet, from the front.
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.moveTo(1.75, 1.35)
  ctx.bezierCurveTo(1.5, 2.9, 2, 3.35, 2.7, 3.35)
  ctx.bezierCurveTo(3.4, 3.35, 3.9, 2.9, 3.65, 1.35)
  ctx.quadraticCurveTo(3.3, 0.95, 2.7, 0.95)
  ctx.quadraticCurveTo(2.1, 0.95, 1.75, 1.35)
  ctx.fill()
  ctx.fillStyle = '#ffd34f'
  ctx.beginPath()
  ctx.moveTo(1.86, 2.55)
  ctx.quadraticCurveTo(2.7, 2.8, 3.54, 2.55)
  ctx.quadraticCurveTo(3.55, 2.05, 3.3, 1.82)
  ctx.quadraticCurveTo(2.7, 1.62, 2.1, 1.82)
  ctx.quadraticCurveTo(1.85, 2.05, 1.86, 2.55)
  ctx.fill()
  b.box(2.62, 2.85, 0.16, 0.5, '#ff6b3d')
  b.write('STOP THIS RIDER', 2.7, 0.48, 0.66, '#fff2e4')
}

const seen: Painter = (b) => {
  const { ctx } = b
  b.wall('#12306a', '#071028')
  b.glow(2.7, 2.7, 2.8, 'rgba(60, 210, 255, 0.55)')
  ctx.fillStyle = '#eafcff'
  ctx.beginPath()
  ctx.moveTo(0.4, 2.7)
  ctx.quadraticCurveTo(2.7, 5.2, 5, 2.7)
  ctx.quadraticCurveTo(2.7, 0.2, 0.4, 2.7)
  ctx.fill()
  b.ball(2.7, 2.7, 1.05, '#16b7d8')
  for (let i = 0; i < 24; i += 1) b.box(2.7 + Math.cos((i / 24) * TAU) * 0.78 - 0.05, 2.7 + Math.sin((i / 24) * TAU) * 0.78 - 0.05, 0.1, 0.1, '#bff7ff')
  b.ball(2.7, 2.7, 0.5, INK)
  b.ball(3, 3, 0.16, '#ffffff')
  b.write('WE SEE YOU', 2.7, 0.6, 0.9, '#7ce7ff')
}

const mothPoster: Painter = (b) => {
  const { ctx } = b
  b.wall('#ff9a2e', '#7a1048')
  b.glow(2.7, 3, 2.6, 'rgba(255, 240, 170, 0.8)')
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(2.7, 2.7)
    ctx.scale(side, 1)
    for (const [color, size] of [['#2a0b2e', 1], ['#ff5aa0', 0.74], ['#ffd98a', 0.42]] as const) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, 0.2)
      ctx.bezierCurveTo(0.7 * size, 1.7 * size, 2.3 * size, 1.9 * size, 2.35 * size, 1 * size)
      ctx.bezierCurveTo(2.3 * size, 0.2 * size, 1.1 * size, -0.1 * size, 0, 0)
      ctx.bezierCurveTo(0.9 * size, -0.2 * size, 1.6 * size, -0.9 * size, 1 * size, -1.4 * size)
      ctx.bezierCurveTo(0.5 * size, -1.5 * size, 0.1, -0.8 * size, 0, -0.3)
      ctx.fill()
    }
    ctx.restore()
  }
  b.box(2.58, 1.7, 0.24, 1.7, '#1a0720')
  b.ball(2.7, 3.45, 0.2, '#1a0720')
  b.write('MOTH & SONS', 2.7, 0.75, 0.86, '#fff6e0')
  b.write('WE TOW WHAT IS LEFT', 2.7, 0.24, 0.36, '#ffd98a')
}

const bowl: Painter = (b) => {
  const { ctx } = b
  b.wall('#0fae9a', '#083a4a')
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'
    ctx.lineWidth = 0.16
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(1.9 + i * 0.8, 2.7)
    ctx.bezierCurveTo(1.5 + i * 0.8, 3.3, 2.4 + i * 0.8, 3.6, 1.95 + i * 0.8, 4.3)
    ctx.stroke()
  }
  ctx.fillStyle = '#ffd27a'
  ctx.beginPath()
  ctx.ellipse(2.7, 2.35, 1.75, 0.42, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ff4f3f'
  ctx.beginPath()
  ctx.moveTo(0.85, 2.35)
  ctx.quadraticCurveTo(1.1, 1.15, 2.1, 1)
  ctx.lineTo(3.3, 1)
  ctx.quadraticCurveTo(4.3, 1.15, 4.55, 2.35)
  ctx.quadraticCurveTo(2.7, 1.75, 0.85, 2.35)
  ctx.fill()
  b.write('LONG NOODLE', 2.7, 0.5, 0.86, '#fff6e0')
}

/** Shops and their names, in the order of their pictures. */
const SHOPS: ReadonlyArray<readonly [name: string, letters: string, back: string, painter: Painter]> = [
  ['NOODLE 9', '#fff0cf', '#a3231c', noodles], ['GHOST ARCADE', '#8ff0ff', '#3a1490', arcade], ['DEEP CUTS', '#ffd98a', '#0f5a52', records],
  ['MOON LAUNDRY', '#ffffff', '#1590a8', laundry], ['NIGHT FLOWERS', '#ffd0e6', '#1f6a3f', flowers], ['FRESH INK', '#ffb0a0', '#5a0a1c', ink],
  ['SPARE PARTS', '#1a1210', '#ff9a2e', parts], ['OPEN 25 HOURS', '#ffffff', '#1f9a5a', corner],
]
const HOMES = [lounge, kitchen, telly, desks]
const POSTERS = [wanted, seen, mothPoster, bowl]
const PICTURES = [...SHOPS.map(([, , , painter]) => painter), ...HOMES, ...POSTERS]
const NAMES_TOP = (PICTURES.length / COLUMNS) * PICTURE.height
const SHEET = { width: COLUMNS * PICTURE.width, height: NAMES_TOP + (SHOPS.length / COLUMNS) * NAME.height }

/** For the walls: how to look something up on the sheet. Pictures start at the lower left. Alpha is low where something stands near the glass. */
export const ROOM_GLSL = /* glsl */ `
uniform sampler2D uRooms;
const float SHOP_PICTURES = ${SHOPS.length.toFixed(1)};
const float HOME_PICTURES = ${HOMES.length.toFixed(1)};
const float POSTER_PICTURES = ${POSTERS.length.toFixed(1)};
const float TEXELS = ${SCALE.toFixed(2)};
vec4 onSheet(float index, vec2 at, float top, float tall, float lod) {
  vec2 inside = clamp(at, vec2(0.012), vec2(0.988));
  float down = top + (floor(index / ${COLUMNS.toFixed(1)}) + 1.0 - inside.y) * tall;
  return textureLod(uRooms, vec2((mod(index, ${COLUMNS.toFixed(1)}) + inside.x) / ${COLUMNS.toFixed(1)}, 1.0 - down), lod);
}
vec4 picture(float index, vec2 at, float lod) { return onSheet(index, at, 0.0, ${(PICTURE.height / SHEET.height).toFixed(6)}, lod); }
vec3 shopName(float index, vec2 at, float lod) { return onSheet(index, at, ${(NAMES_TOP / SHEET.height).toFixed(6)}, ${(NAME.height / SHEET.height).toFixed(6)}, lod).rgb; }
`

/** One sheet with every picture and every name. */
export const paintedRooms = () => new Painted(SHEET.width, SHEET.height, (ctx) => {
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, SHEET.width, SHEET.height)
  const cell = (index: number, top: number, { width, height }: { width: number; height: number }, draw: () => void) => {
    ctx.save()
    ctx.translate((index % COLUMNS) * width, top + Math.floor(index / COLUMNS) * height)
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()
    draw()
    ctx.restore()
  }
  PICTURES.forEach((painter, i) => cell(i, 0, PICTURE, () => {
    ctx.translate(0, PICTURE.height)
    ctx.scale(SCALE, -PICTURE.height / ROOM.tall)
    painter(new Brush(ctx, new Rng(500 + i)))
  }))
  SHOPS.forEach(([name, letters, back], i) => cell(i, NAMES_TOP, NAME, () => {
    ctx.fillStyle = back
    ctx.fillRect(0, 0, NAME.width, NAME.height)
    ctx.font = `800 ${NAME.height * 0.86}px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = letters
    ctx.shadowBlur = 10
    ctx.fillStyle = letters
    ctx.fillText(name, NAME.width / 2, NAME.height * 0.54, NAME.width * 0.86)
  }))
})
