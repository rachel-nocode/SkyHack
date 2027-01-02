import * as THREE from 'three'
import { FONT } from '../font'
import { TAU } from '../sim/math'

/**
 * Race graphics for bikes and suits, painted on canvases at start-up. Coordinates are metres
 * on the model, so a stripe drawn on a bike at y 0.6 lands 60 cm above the road.
 */

export type PatternId = 'slash' | 'fade' | 'chequer' | 'hazard' | 'flame' | 'split' | 'bolt' | 'web'

export interface Livery {
  number: string
  name: string
  pattern: PatternId
  paint: string
  accent: string
  /** Colour for lettering that has to stand out from the paint. */
  ink: string
  suit: string
  /** Who pays for the bike: one of the companies with a billboard along the road. */
  sponsor: string
}

type Pen = CanvasRenderingContext2D

/**
 * How the bike's canvas is shared out, from the top: its left side, its right side, then the bike seen
 * from above. z runs left to right. Up the sides runs y, and down the last strip runs x.
 */
export const BIKE_CANVAS = { fromZ: -1.03, toZ: 1.03, fromY: 0.15, toY: 1.1, halfWidth: 0.25, sideShare: 0.36 } as const

const PATTERNS: Record<PatternId, (pen: Pen, livery: Livery) => void> = {
  slash: (pen, { accent, ink }) => {
    band(pen, accent, -0.62, 0.2)
    band(pen, ink, -0.36, 0.035)
    band(pen, accent, -0.27, 0.05)
    band(pen, accent, 0.62, 0.16)
    band(pen, ink, 0.83, 0.03)
  },
  fade: (pen, { accent }) => {
    pen.fillStyle = accent
    for (let i = 0; i < 26; i += 1) {
      for (let j = 0; j < 14; j += 1) {
        const size = 0.043 * Math.max(0, 1 - i / 22)
        pen.beginPath()
        pen.arc(-1 + i * 0.06 + (j % 2) * 0.03, 0.16 + j * 0.07, size, 0, TAU)
        pen.fill()
      }
    }
  },
  chequer: (pen, { accent }) => {
    pen.fillStyle = accent
    for (let i = 0; i < 9; i += 1) {
      for (let j = 0; j < 14; j += 1) if ((i + j) % 2) pen.fillRect(0.42 + i * 0.07, 0.15 + j * 0.07, 0.071, 0.071)
    }
    band(pen, accent, -0.55, 0.14)
  },
  hazard: (pen, { accent }) => {
    for (let i = 0; i < 12; i += 1) band(pen, accent, -1.15 + i * 0.21, 0.085)
  },
  flame: (pen, { accent, ink }) => {
    for (const [color, reach] of [[accent, 1], [ink, 0.62]] as const) {
      pen.fillStyle = color
      pen.beginPath()
      pen.moveTo(-1.05, 0.1)
      for (let i = 0; i < 6; i += 1) {
        const y = 0.2 + i * 0.16
        const tip = -0.95 + reach * (i % 2 ? 1.05 : 0.72)
        pen.bezierCurveTo(-0.7, y - 0.05, tip - 0.35, y + 0.02, tip, y + 0.06)
        pen.bezierCurveTo(tip - 0.3, y + 0.08, -0.72, y + 0.05, -0.86, y + 0.12)
      }
      pen.lineTo(-1.05, 1.2)
      pen.closePath()
      pen.fill()
    }
  },
  split: (pen, { accent }) => {
    pen.fillStyle = accent
    pen.beginPath()
    pen.moveTo(-1.05, 0.1)
    pen.lineTo(1.05, 0.1)
    pen.lineTo(1.05, 0.9)
    pen.lineTo(0.3, 0.8)
    pen.lineTo(-0.2, 0.62)
    pen.lineTo(-1.05, 0.7)
    pen.closePath()
    pen.fill()
  },
  bolt: (pen, { accent, ink }) => {
    for (const [color, grow] of [[ink, 0.03], [accent, 0]] as const) {
      pen.fillStyle = color
      pen.strokeStyle = color
      pen.lineWidth = grow
      pen.beginPath()
      for (const [z, y] of [[-1.0, 0.62], [-0.2, 0.74], [-0.28, 0.6], [0.4, 0.78], [0.3, 0.88], [1.0, 1.0], [0.42, 1.0], [0.1, 0.9], [0.18, 1.0], [-0.42, 0.9], [-0.35, 0.98]]) pen.lineTo(z, y)
      pen.closePath()
      pen.fill()
      if (grow) pen.stroke()
    }
  },
  web: (pen, { accent }) => {
    pen.strokeStyle = accent
    pen.lineWidth = 0.012
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * TAU
      pen.beginPath()
      pen.moveTo(-0.45, 0.72)
      pen.lineTo(-0.45 + Math.cos(angle) * 2, 0.72 + Math.sin(angle) * 2)
      pen.stroke()
    }
    for (let r = 0.12; r < 1.6; r += 0.13) {
      pen.beginPath()
      for (let i = 0; i <= 16; i += 1) {
        const angle = (i / 16) * TAU
        pen.lineTo(-0.45 + Math.cos(angle) * r, 0.72 + Math.sin(angle) * r)
      }
      pen.stroke()
    }
  },
}

/** A leaning stripe across the side view. */
function band(pen: Pen, color: string, z: number, width: number): void {
  pen.fillStyle = color
  pen.beginPath()
  pen.moveTo(z, 0.1)
  pen.lineTo(z + width, 0.1)
  pen.lineTo(z + width + 0.42, 1.15)
  pen.lineTo(z + 0.42, 1.15)
  pen.closePath()
  pen.fill()
}

interface Lettering {
  text: string
  /** The middle of the word. */
  at: [number, number]
  height: number
  color: string
  /** For surfaces seen the other way round. */
  flip?: boolean
  lean?: number
  /** Turns the word anticlockwise, in radians. */
  turn?: number
  /** Colour of a thin border, so the word stays readable on top of a pattern. */
  edge?: string
}

/** Writes in metres. */
function letter(pen: Pen, { text, at, height, color, flip = false, lean = -0.18, turn = 0, edge }: Lettering): void {
  pen.save()
  pen.translate(...at)
  pen.rotate(turn)
  pen.scale((flip ? -1 : 1) * (height / 100), -height / 100)
  pen.transform(1, 0, lean, 1, 0, 0)
  pen.font = `800 138px ${FONT}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  if (edge) {
    pen.strokeStyle = edge
    pen.lineWidth = 22
    pen.lineJoin = 'round'
    pen.strokeText(text, 0, 6)
  }
  pen.fillStyle = color
  pen.fillText(text, 0, 6)
  pen.restore()
}

function finish(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Whichever choice is easiest to read on a background. */
function standOut(background: string, choices: string[]): string {
  const base = new THREE.Color(background)
  const apart = (hex: string) => {
    const { r, g, b } = new THREE.Color(hex)
    return Math.abs(Math.sqrt(r) - Math.sqrt(base.r)) + Math.abs(Math.sqrt(g) - Math.sqrt(base.g)) * 1.5 + Math.abs(Math.sqrt(b) - Math.sqrt(base.b)) * 0.6
  }
  return choices.reduce((best, choice) => (apart(choice) > apart(best) ? choice : best))
}

/** Starts from a solid coat of paint. See-through gaps would leave a dark edge around every graphic. */
function coat(size: number, color: string): [HTMLCanvasElement, Pen] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const pen = canvas.getContext('2d', { alpha: false })!
  pen.fillStyle = color
  pen.fillRect(0, 0, size, size)
  return [canvas, pen]
}

export function paintBikeLivery(livery: Livery, size: number): THREE.CanvasTexture {
  const [canvas, pen] = coat(size, livery.paint)
  const { fromZ, toZ, fromY, toY, halfWidth, sideShare } = BIKE_CANVAS
  const { number, name, sponsor, paint, accent, ink } = livery
  const side = size * sideShare
  for (const flip of [false, true]) {
    const top = flip ? side : 0
    strip(pen, top, size, side, () => {
      pen.translate(0, top + side)
      pen.scale(size / (toZ - fromZ), -side / (toY - fromY))
      pen.translate(-fromZ, -fromY)
      PATTERNS[livery.pattern](pen, livery)
      letter(pen, { text: number, at: [-0.44, 0.757], height: 0.17, color: ink, edge: paint, flip })
      letter(pen, { text: sponsor, at: [-0.045, 0.262], height: sponsor.length > 9 ? 0.05 : 0.066, color: ink, edge: paint, flip, turn: -0.06 })
      letter(pen, { text: 'OVERDRIVE', at: [-0.17, 0.904], height: 0.028, color: ink, edge: paint, flip })
      letter(pen, { text: name, at: [0.63, 0.888], height: 0.04, color: ink, edge: paint, flip, turn: 0.2 })
    })
  }
  const above = size - side * 2
  strip(pen, side * 2, size, above, () => {
    pen.translate(0, side * 2 + above / 2)
    pen.scale(size / (toZ - fromZ), above / (halfWidth * 2))
    pen.translate(-fromZ, 0)
    pen.fillStyle = accent
    // Twin stripes run from the front wheel to the seat.
    for (const x of [-0.05, 0.018]) pen.fillRect(-1.05, x, 1.35, 0.032)
    pen.fillRect(0.5, -0.058, 0.4, 0.116)
    pen.fillStyle = paint
    pen.fillRect(-0.9, -0.2, 0.205, 0.4)
    const digits = number.length > 1 ? 0.092 : 0.125
    // On the tail for whoever is behind, and on the nose for whoever is about to be passed.
    for (const [z, facing, color, edge] of [[0.7, 1, standOut(accent, [ink, paint]), accent], [-0.782, -1, ink, paint]] as const) {
      pen.save()
      pen.transform(0, facing, -facing, 0, z, 0)
      letter(pen, { text: number, at: [0, 0], height: digits, color, edge, lean: 0 })
      pen.restore()
    }
  })
  return finish(canvas)
}

/** Paints one strip of a canvas without spilling into its neighbours. */
function strip(pen: Pen, top: number, width: number, height: number, draw: () => void): void {
  pen.save()
  pen.beginPath()
  pen.rect(0, top, width, height)
  pen.clip()
  draw()
  pen.restore()
}

type Box = readonly [number, number, number, number]

/**
 * How a suit's canvas is shared out. Each panel has its place on the canvas (left, top, width, height, from
 * 0 to 1), then the metres it covers (left, bottom, right, top) the way someone looking at it sees them.
 */
export type SuitCanvas = Record<'back' | 'helmet' | 'sleeve' | 'legR' | 'legL' | 'shin' | 'chest', readonly [place: Box, covers: Box]>

/** Pale top, coloured flanks, the number on the back, and the rider's name on the seat, where whoever is behind can read it. */
export function paintSuitLivery(livery: Livery, layout: SuitCanvas, size: number): THREE.CanvasTexture {
  const [canvas, pen] = coat(size, livery.suit)
  const { number, name, sponsor, pattern, paint, accent, ink, suit } = livery
  const onSuit = standOut(suit, [paint, accent])

  const panel = (id: keyof SuitCanvas, background: string, draw: () => void) => {
    const [[x, y, width, height], [left, bottom, right, top]] = layout[id]
    pen.save()
    pen.beginPath()
    pen.rect(x * size, y * size, width * size, height * size)
    pen.clip()
    pen.translate(x * size, y * size)
    pen.scale((width * size) / (right - left), (height * size) / (bottom - top))
    pen.translate(-left, -top)
    fill(pen, background, [[left, bottom], [right, bottom], [right, top], [left, top]])
    draw()
    pen.restore()
  }
  /** The bike's own pattern, shrunk to fit clothes. `at` is where the middle of the bike would be. */
  const echo = (at: [number, number], scale: number) => {
    pen.save()
    pen.translate(...at)
    pen.scale(scale, Math.abs(scale))
    pen.translate(0, -0.62)
    PATTERNS[pattern](pen, livery)
    pen.restore()
  }

  panel('back', suit, () => {
    for (const side of [-1, 1]) {
      const both = (points: Point[]) => points.map(([x, y]): Point => [x * side, y])
      fill(pen, paint, both([[0, 0.62], [0.2, 0.62], [0.2, 0.40], [0.118, 0.44], [0.07, 0.40], [0, 0.40]]))
      fill(pen, accent, both([[0.2, 0.425], [0.2, 0.36], [0.128, 0.27], [0.104, 0.262], [0.118, 0.30], [0.150, 0.375], [0.118, 0.422]]))
      fill(pen, accent, both([[0.2, 0.16], [0.2, 0], [0.132, 0], [0.158, 0.07], [0.148, 0.16]]))
    }
    letter(pen, { text: number, at: [0, 0.332], height: number.length > 1 ? 0.112 : 0.126, color: onSuit, lean: 0 })
    letter(pen, { text: name, at: [0, 0.094], height: name.length > 5 ? 0.05 : 0.062, color: onSuit, lean: 0 })
  })

  panel('helmet', paint, () => {
    echo([0.05, 0.05], 0.44)
    echo([-0.05, 0.05], -0.44)
    for (const side of [-1, 1]) letter(pen, { text: sponsor, at: [side * 0.215, 0.045], height: sponsor.length > 9 ? 0.026 : 0.032, color: ink, edge: paint, turn: (side * Math.PI) / 2 })
  })

  for (const [id, forward] of [['legR', 1], ['legL', -1]] as const) {
    panel(id, suit, () => {
      fill(pen, paint, [[forward * 0.36, 0.12], [forward * 0.25, 0.12], [forward * 0.284, 0.0], [forward * 0.25, -0.11], [forward * 0.36, -0.11]])
      fill(pen, accent, [[forward * 0.25, 0.12], [forward * 0.232, 0.12], [forward * 0.266, 0.0], [forward * 0.232, -0.11], [forward * 0.25, -0.11], [forward * 0.284, 0.0]])
      letter(pen, { text: sponsor, at: [forward * 0.165, 0.016], height: sponsor.length > 9 ? 0.028 : 0.036, color: onSuit, lean: -0.18 * forward })
    })
  }

  panel('sleeve', suit, () => {
    fill(pen, paint, [[-0.09, -0.05], [0.09, -0.05], [0.09, -0.118], [0, -0.138], [-0.09, -0.118]])
    fill(pen, accent, [[-0.09, -0.118], [0, -0.138], [0.09, -0.118], [0.09, -0.13], [0, -0.15], [-0.09, -0.13]])
    letter(pen, { text: number, at: [0, -0.19], height: 0.052, color: onSuit, lean: 0 })
    fill(pen, accent, [[-0.09, -0.40], [0, -0.42], [0.09, -0.40], [0.09, -0.49], [-0.09, -0.49]])
    fill(pen, paint, [[-0.09, -0.385], [0, -0.405], [0.09, -0.385], [0.09, -0.40], [0, -0.42], [-0.09, -0.40]])
  })

  panel('shin', suit, () => {
    fill(pen, accent, [[-0.07, -0.14], [0.14, -0.10], [0.14, -0.125], [-0.07, -0.165]])
    // The painted plate on the front of the boot.
    fill(pen, paint, [[-0.07, -0.186], [0.14, -0.186], [0.14, -0.38], [-0.07, -0.38]])
    fill(pen, accent, [[-0.07, -0.30], [0.071, -0.265], [0.14, -0.30], [0.14, -0.38], [-0.07, -0.38]])
  })

  panel('chest', suit, () => {
    fill(pen, paint, [[-0.19, 0.61], [0.19, 0.61], [0.19, 0.50], [0, 0.45], [-0.19, 0.50]])
    fill(pen, accent, [[-0.19, 0.50], [0, 0.45], [0.19, 0.50], [0.19, 0.478], [0, 0.428], [-0.19, 0.478]])
    letter(pen, { text: 'OVERDRIVE', at: [0, 0.52], height: 0.034, color: ink, edge: paint, lean: 0 })
    letter(pen, { text: sponsor, at: [0, 0.375], height: sponsor.length > 9 ? 0.03 : 0.04, color: onSuit, lean: 0 })
  })
  return finish(canvas)
}

type Point = [number, number]

function fill(pen: Pen, color: string, points: Point[]): void {
  pen.fillStyle = color
  pen.beginPath()
  for (const point of points) pen.lineTo(...point)
  pen.closePath()
  pen.fill()
}
