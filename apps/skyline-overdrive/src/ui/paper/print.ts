import inkUrl from './ink.webp'
import paperUrl from './paper.webp'

/** The same colours and letters as in paper.css, for printing on a canvas. */
export const INK = '#101418'
export const PAPER = '#dfe4e3'
export const RED = '#f0431c'
export const STAMP = '#cf3a1c'
export const heavy = (size: number) => `900 ${size}px "Archivo Expanded", "Arial Black", sans-serif`
export const typed = (size: number) => `${size}px "Special Elite", "Courier New", monospace`

/** How big one tile of the two textures is, in pixels of the poster. */
const TILE = 620

export interface Textures {
  paper: HTMLImageElement
  ink: HTMLImageElement
}

async function load(src: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

/** Everything it takes to print: the paper, the worn ink, and the letters. */
export async function loadTextures(): Promise<Textures> {
  const [paper, ink] = await Promise.all([load(paperUrl), load(inkUrl), document.fonts.load(heavy(100)), document.fonts.load(typed(100))])
  return { paper, ink }
}

/** Covers a whole canvas with one of the textures. */
export function cover(pen: CanvasRenderingContext2D, texture: HTMLImageElement, how: GlobalCompositeOperation): void {
  const tiles = pen.createPattern(texture, 'repeat')!
  tiles.setTransform(new DOMMatrix().scale(TILE / texture.width))
  pen.save()
  pen.globalCompositeOperation = how
  pen.fillStyle = tiles
  pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height)
  pen.restore()
}

/** Prints something with worn ink: whatever is underneath shows through in places. */
export function print(onto: CanvasRenderingContext2D, ink: HTMLImageElement, draw: (pen: CanvasRenderingContext2D) => void): void {
  const { width, height } = onto.canvas
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
  draw(pen)
  cover(pen, ink, 'destination-in')
  onto.drawImage(pen.canvas, 0, 0)
}
