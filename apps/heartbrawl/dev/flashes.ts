/** What can flash: the light itself, and strong red, which harms people sooner than any other colour. */
export type Kind = 'light' | 'red'
export const KINDS: readonly Kind[] = ['light', 'red']
/** How much there has to be more or less of it to count. Light goes from 0 for black to 1 for white, red from 0 to 1 for pure red. */
const CLEARLY: Record<Kind, number> = { light: 0.1, red: 20 / 320 }
/** Between two pictures that both have more of it than this, nobody sees a flash. */
const GLARE: Record<Kind, number> = { light: 0.8, red: Infinity }
/** From this share of all the light in it, a red is a strong one. */
const STRONG = 0.8
/** The picture is cut into this many pieces. Half of them each way make a quarter of it. */
const ACROSS = 6
const DOWN = 4

/** The light a screen gives off for each of its 256 steps. */
const LIGHT = Float32Array.from({ length: 256 }, (_, i) => {
  const value = i / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
})

/** Counts the flashes in one part of the picture. A flash is one change for the brighter and one for the darker. */
export class FlashCounter {
  private readonly clearly: number
  private readonly glare: number
  private readonly changes: number[] = []
  private way = 0
  private high = -Infinity
  private low = Infinity

  constructor(kind: Kind = 'light') {
    this.clearly = CLEARLY[kind]
    this.glare = GLARE[kind]
  }

  /** Takes how much of it there is at this second, and says how many flashes there were in the last one. */
  see(amount: number, time: number): number {
    this.high = Math.max(this.high, amount)
    this.low = Math.min(this.low, amount)
    const more = this.way <= 0 && amount - this.low >= this.clearly && this.low < this.glare
    const less = this.way >= 0 && this.high - amount >= this.clearly && amount < this.glare
    if (more || less) {
      this.changes.push(time)
      this.way = more ? 1 : -1
      this.high = amount
      this.low = amount
    }
    while (time - this.changes[0] >= 1) this.changes.shift()
    return this.changes.length / 2
  }
}

/** How much light and how much strong red there is in each quarter of a picture. */
export function quarters(pixels: Uint8Array, width: number, height: number): Record<Kind, number[]> {
  const light = new Float64Array(ACROSS * DOWN)
  const red = new Float64Array(ACROSS * DOWN)
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor((y * DOWN) / height) * ACROSS
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4
      const piece = row + Math.floor((x * ACROSS) / width)
      const [r, g, b] = [LIGHT[pixels[at]], LIGHT[pixels[at + 1]], LIGHT[pixels[at + 2]]]
      light[piece] += r * 0.2126 + g * 0.7152 + b * 0.0722
      if (r >= (r + g + b) * STRONG) red[piece] += r - g - b
    }
  }
  const size = (width * height) / 4
  return { light: overlapping(light, size), red: overlapping(red, size) }
}

/** Adds the pieces up to quarters. They overlap, or a flash could hide where two of them meet. */
function overlapping(pieces: Float64Array, size: number): number[] {
  const found: number[] = []
  for (let top = 0; top <= DOWN / 2; top += 1) {
    for (let left = 0; left <= ACROSS / 2; left += 1) {
      let sum = 0
      for (let y = top; y < top + DOWN / 2; y += 1) for (let x = left; x < left + ACROSS / 2; x += 1) sum += pieces[y * ACROSS + x]
      found.push(sum / size)
    }
  }
  return found
}
