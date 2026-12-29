import * as THREE from 'three'
import { TAU } from '../sim/math'
import { SIGN_FONT } from './signs'

/**
 * Race graphics for bikes and suits, painted on canvases at start-up. Coordinates are metres
 * on the model, so a stripe drawn at y 0.6 lands 60 cm above the road.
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
}

type Pen = CanvasRenderingContext2D

/** The bike's side view: z runs left to right, y runs up. */
const SIDE = { fromZ: -1.03, toZ: 1.03, fromY: 0.15, toY: 1.1 }
/** The bike seen from above: z runs left to right, x runs down. */
const TOP = 0.25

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

/** Writes in metres, centred on a point. `flip` is for surfaces seen the other way round. */
function letter(pen: Pen, text: string, z: number, y: number, height: number, color: string, flip: boolean, lean = -0.18): void {
  pen.save()
  pen.translate(z, y)
  pen.scale((flip ? -1 : 1) * (height / 100), -height / 100)
  pen.transform(1, 0, lean, 1, 0, 0)
  pen.font = `800 138px ${SIGN_FONT}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = color
  pen.fillText(text, 0, 6)
  pen.restore()
}

function finish(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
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

/** Top quarter: left side. Second quarter: right side. Bottom half: from above. */
export function paintBikeLivery(livery: Livery, size: number): THREE.CanvasTexture {
  const [canvas, pen] = coat(size, livery.paint)
  const { fromZ, toZ, fromY, toY } = SIDE
  const quarter = size / 4
  for (const right of [false, true]) {
    pen.save()
    pen.beginPath()
    pen.rect(0, right ? quarter : 0, size, quarter)
    pen.clip()
    pen.translate(0, (right ? quarter : 0) + quarter)
    pen.scale(size / (toZ - fromZ), -quarter / (toY - fromY))
    pen.translate(-fromZ, -fromY)
    PATTERNS[livery.pattern](pen, livery)
    letter(pen, livery.number, -0.22, 0.55, 0.24, livery.ink, right)
    letter(pen, livery.name, 0.68, 0.905, 0.055, livery.ink, right)
    letter(pen, 'OVERDRIVE', -0.68, 0.865, 0.033, livery.ink, right)
    pen.restore()
  }
  pen.save()
  pen.beginPath()
  pen.rect(0, size / 2, size, size / 2)
  pen.clip()
  pen.translate(0, size * 0.75)
  pen.scale(size / (toZ - fromZ), size / 2 / (TOP * 2))
  pen.translate(-fromZ, 0)
  pen.fillStyle = livery.accent
  // Twin stripes from nose to tail, with the number on the seat hump for whoever is behind.
  for (const x of [-0.055, 0.02]) pen.fillRect(-1.05, x, 1.35, 0.035)
  pen.fillRect(0.5, -0.2, 0.36, 0.4)
  pen.save()
  pen.translate(0.68, 0)
  pen.transform(0, 1, -1, 0, 0, 0)
  letter(pen, livery.number, 0, 0, 0.2, livery.ink, false, 0)
  pen.restore()
  pen.restore()
  return finish(canvas)
}

/** Left half: the rider's back. Right half: the chest. x runs across, y runs up, in metres. */
export function paintSuitLivery(livery: Livery, size: number): THREE.CanvasTexture {
  const [canvas, pen] = coat(size, livery.suit)
  for (const front of [false, true]) {
    pen.save()
    pen.beginPath()
    pen.rect(front ? size / 2 : 0, 0, size / 2, size)
    pen.clip()
    pen.translate((front ? size / 2 : 0) + size / 4, size)
    pen.scale(size / 2 / 1, -size / 2)
    // Shoulder yoke and side stripes.
    pen.fillStyle = livery.paint
    pen.beginPath()
    for (const [x, y] of [[-0.6, 1.7], [0.6, 1.7], [0.6, 1.34], [0.2, 1.37], [0, front ? 1.22 : 1.3], [-0.2, 1.37], [-0.6, 1.34]]) pen.lineTo(x, y)
    pen.closePath()
    pen.fill()
    pen.fillStyle = livery.accent
    for (const side of [-1, 1]) {
      pen.beginPath()
      for (const [x, y] of [[0.6, 1.325], [0.205, 1.355], [0.12, 1.02], [0.15, 0.94], [0.17, 1.02], [0.235, 1.31], [0.6, 1.29]]) pen.lineTo(side * x, y)
      pen.closePath()
      pen.fill()
      pen.fillRect(side * 0.135 - 0.02, 0, 0.04, 0.9)
    }
    // Seen from behind, the rider's right is on the viewer's right.
    if (front) letter(pen, 'OVERDRIVE', 0, 1.325, 0.027, livery.ink, true, 0)
    else {
      letter(pen, livery.name, 0, 1.345, 0.05, livery.ink, false, 0)
      letter(pen, livery.number, 0, 1.17, 0.23, standOut(livery.suit, [livery.paint, livery.accent]), false, 0)
    }
    pen.restore()
  }
  return finish(canvas)
}

export const SIDE_VIEW = SIDE
export const TOP_VIEW = TOP
