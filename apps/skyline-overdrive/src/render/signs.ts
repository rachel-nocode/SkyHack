import * as THREE from 'three'
import { withAir } from './atmosphere'

/**
 * Every sign in the world is painted onto one canvas when the game starts, so all of them
 * draw together. Lettering uses the same highway typeface as the rest of the interface.
 */

export const SIGN_FONT = '"Barlow Condensed", "Arial Narrow", sans-serif'

const SIZE = 2048

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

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
  ctx.font = `${weight} ${size}px ${SIGN_FONT}`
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

const nameplate = (text: string): Painter => (ctx, w, h) => {
  ctx.fillStyle = '#1a1613'
  ctx.fillRect(0, 0, w, h)
  write(ctx, text, w / 2, h * 0.54, h * 0.9, '#ffe2b0', { align: 'center' })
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

const SIGNS = {
  route: { size: [188, 188], paint: route },
  golden: { size: [660, 188], paint: guide('GOLDEN MILE', 'All lanes. No limits.') },
  atrium: { size: [660, 188], paint: guide('THE ATRIUM', 'Through the building') },
  thunderhead: { size: [660, 188], paint: guide('THUNDERHEAD', 'Road enters cloud') },
  afterdark: { size: [660, 188], paint: guide('AFTERDARK', 'City centre and finish') },
  storm: { size: [660, 188], paint: warning('STORM AHEAD', 'Road drops into the cloud') },
  bridgeOut: { size: [660, 188], paint: warning('BRIDGE OUT', 'Go faster') },
  finish: { size: [1800, 220], paint: gate('FINISH') },
  start: { size: [1800, 220], paint: gate('OVERDRIVE') },
  atriumName: { size: [900, 120], paint: nameplate('THE ATRIUM') },
  boardGravity: { size: [668, 254], paint: board(['#0f4c5c', '#1b9aaa'], 'GRAVITY', 'INSURANCE. We cover falls over 1,000 ft') },
  boardTow: { size: [668, 254], paint: board(['#ffb703', '#fb5607'], 'MOTH & SONS', 'Towing. Salvage. No questions.', INK) },
  boardHotel: { size: [668, 254], paint: board(['#3d1e6d', '#d6336c'], 'SLEEP HIGH', 'Hotel rooms from floor 90 up') },
  boardTool: { size: [668, 254], paint: board(['#d7263d', '#7a0c1c'], 'BIG SLEDGE', 'Hand tools that hit different') },
  boardRadio: { size: [668, 254], paint: board(['#101820', '#24405a'], '99.9 STATIC', 'Loud all night', '#7ce7ff') },
  boardNoodle: { size: [668, 254], paint: board(['#fff3d6', '#ffd08a'], 'LONG NOODLE', 'Open until the storm clears', '#b3261e') },
} as const satisfies Record<string, { size: readonly [number, number]; paint: Painter }>

export type SignId = keyof typeof SIGNS

/** Packs the signs into rows, tallest first. */
function layOut(): Record<SignId, Rect> {
  const ids = (Object.keys(SIGNS) as SignId[]).sort((a, b) => SIGNS[b].size[1] - SIGNS[a].size[1])
  const rects = {} as Record<SignId, Rect>
  const gap = 8
  let x = gap
  let y = gap
  let rowHeight = 0
  for (const id of ids) {
    const [width, height] = SIGNS[id].size
    if (x + width + gap > SIZE) {
      x = gap
      y += rowHeight + gap
      rowHeight = 0
    }
    rects[id] = { x, y, width, height }
    rowHeight = Math.max(rowHeight, height)
    x += width + gap
  }
  return rects
}

const RECTS = layOut()

function paintAtlas(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  for (const id of Object.keys(SIGNS) as SignId[]) {
    const { x, y, width, height } = RECTS[id]
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, width, height)
    ctx.clip()
    ctx.translate(x, y)
    SIGNS[id].paint(ctx, width, height)
    ctx.restore()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

/** Collects sign faces, then builds them as one mesh. Faces point along +Z, towards oncoming riders. */
export class SignFaces {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly shine: number[] = []
  private readonly index: number[] = []

  /** `glow` is how bright the face is by itself: 0 for painted metal, 1 and up for screens. */
  add(id: SignId, matrix: THREE.Matrix4, width: number, glow: number): number {
    const rect = RECTS[id]
    const height = (width * rect.height) / rect.width
    const base = this.positions.length / 3
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix)
    for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = new THREE.Vector3((cx - 0.5) * width, (cy - 0.5) * height, 0).applyMatrix4(matrix)
      this.positions.push(p.x, p.y, p.z)
      this.normals.push(normal.x, normal.y, normal.z)
      this.uvs.push((rect.x + cx * rect.width) / SIZE, 1 - (rect.y + (1 - cy) * rect.height) / SIZE)
      this.shine.push(glow)
    }
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    return height
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('shine', new THREE.Float32BufferAttribute(this.shine, 1))
    geometry.setIndex(this.index)
    return geometry
  }
}

export function signMaterial(anisotropy: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: paintAtlas(anisotropy), roughness: 0.55 })
  return withAir(material, {
    key: 'sign',
    extend: (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShine;')
        .replace('#include <emissivemap_fragment>', /* glsl */ `
          float dark = max(uNight, uStorm);
          totalEmissiveRadiance += diffuseColor.rgb * vShine * mix(0.55, 1.5, dark);
        `)
    },
  })
}
