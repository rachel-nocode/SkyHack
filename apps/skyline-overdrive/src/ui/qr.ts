/**
 * Square codes that any phone camera can read, made after the public standard (ISO/IEC 18004).
 * Only as much of it as a long link needs: bigger codes, and the lowest level of error correction.
 */

/** Two of these fit into eleven squares, where two of anything else take sixteen. */
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'
const LETTERS_AT_THE_END = /[0-9A-Z $%*+\-./:]*$/

/** The first version in the list below. Every version has four more squares a side than the one before. */
const SMALLEST = 10
/** The data is cut into blocks, and each gets its own check bytes. */
const VERSIONS: ReadonlyArray<readonly [checkBytes: number, blocks: number]> = [
  [18, 4], [20, 4], [24, 4], [26, 4], [30, 4], [22, 6], [24, 6], [28, 6], [30, 6],
  [28, 7], [28, 8], [28, 8], [28, 9], [30, 9], [30, 10], [26, 12], [28, 12],
]
/** Fills up whatever room is left. */
const PADDING = [0xec, 0x11]

/** Rows of squares, true for a dark one. The code still needs a light border of four squares all around. */
export function qrCode(text: string): boolean[][] {
  const bits = spell(text)
  const index = VERSIONS.findIndex((_, i) => bits.length <= dataBytes(i + SMALLEST) * 8)
  if (index < 0) throw new Error(`Too long for a code: ${text.length} letters`)
  const version = index + SMALLEST
  const sheet = new Sheet(version)
  sheet.fill(interleave(toBytes(bits, dataBytes(version)), version))
  return sheet.dark
}

/** Squares left for data, once everything a camera needs to find its way is in place. */
function squaresIn(version: number): number {
  const marks = Math.floor(version / 7) + 2
  return (16 * version + 128) * version + 28 - ((25 * marks - 10) * marks - 55)
}

function dataBytes(version: number): number {
  const [checkBytes, blocks] = VERSIONS[version - SMALLEST]
  return Math.floor(squaresIn(version) / 8) - checkBytes * blocks
}

// --- What it says ----------------------------------------------------------

/** An address goes in letter by letter. A long run of capitals and numbers at the end of it takes a third less room. */
function spell(text: string): number[] {
  const bits: number[] = []
  const add = (value: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) bits.push((value >> i) & 1)
  }
  const cut = text.search(LETTERS_AT_THE_END)
  const plain = new TextEncoder().encode(text.slice(0, cut))
  if (plain.length > 0) {
    add(0b0100, 4)
    add(plain.length, 16)
    for (const byte of plain) add(byte, 8)
  }
  const capitals = [...text.slice(cut)].map((letter) => LETTERS.indexOf(letter))
  if (capitals.length > 0) {
    add(0b0010, 4)
    add(capitals.length, 11)
    for (let i = 0; i + 1 < capitals.length; i += 2) add(capitals[i] * LETTERS.length + capitals[i + 1], 11)
    if (capitals.length % 2 === 1) add(capitals[capitals.length - 1], 6)
  }
  return bits
}

function toBytes(bits: readonly number[], room: number): number[] {
  // Four zeros say that this was all, if there is room for them.
  const length = Math.min(room, Math.ceil((bits.length + 4) / 8))
  const bytes = Array.from({ length }, (_, i) => Array.from({ length: 8 }, (_, j) => bits[i * 8 + j] ?? 0).reduce((sum, bit) => sum * 2 + bit, 0))
  for (let i = 0; bytes.length < room; i += 1) bytes.push(PADDING[i % PADDING.length])
  return bytes
}

// --- Check bytes: with them a camera can work out what it misread -----------

/** Multiplies two bytes in a way that never gives more than a byte. */
function times(a: number, b: number): number {
  let product = 0
  for (let i = 7; i >= 0; i -= 1) product = (product << 1) ^ ((product >> 7) * 0x11d) ^ (((b >> i) & 1) * a)
  return product
}

function divisorOf(length: number): number[] {
  const divisor: number[] = [...Array(length - 1).fill(0), 1]
  let root = 1
  for (let i = 0; i < length; i += 1) {
    for (let j = 0; j < length; j += 1) divisor[j] = times(divisor[j], root) ^ (divisor[j + 1] ?? 0)
    root = times(root, 2)
  }
  return divisor
}

function remainder(data: readonly number[], divisor: readonly number[]): number[] {
  let rest: number[] = Array(divisor.length).fill(0)
  for (const byte of data) {
    const factor = byte ^ rest[0]
    rest = divisor.map((part, i) => (rest[i + 1] ?? 0) ^ times(part, factor))
  }
  return rest
}

/** Blocks take turns, one byte each, so that a scratch never ruins a whole block. */
function interleave(data: readonly number[], version: number): number[] {
  const [checkBytes, count] = VERSIONS[version - SMALLEST]
  const divisor = divisorOf(checkBytes)
  const short = Math.floor(data.length / count)
  /** The last few blocks are one byte longer, if it does not come out even. */
  const shortBlocks = count - (data.length % count)
  const blocks = Array.from({ length: count }, (_, i) => {
    const start = i * short + Math.max(0, i - shortBlocks)
    return data.slice(start, start + short + (i < shortBlocks ? 0 : 1))
  })
  const checks = blocks.map((block) => remainder(block, divisor))
  const inTurns = (rows: readonly number[][], length: number) =>
    Array.from({ length }, (_, i) => rows.flatMap((row) => (i < row.length ? [row[i]] : []))).flat()
  return [...inTurns(blocks, short + 1), ...inTurns(checks, checkBytes)]
}

// --- What it looks like ------------------------------------------------------

/** The check bits that go behind the small print. */
function checkBits(value: number, count: number, divisor: number): number {
  let rest = value
  for (let i = 0; i < count; i += 1) rest = (rest << 1) ^ ((rest >> (count - 1)) * divisor)
  return (value << count) | rest
}

class Sheet {
  readonly dark: boolean[][]
  /** Squares that are not for data. */
  private readonly taken: boolean[][]
  private readonly size: number

  constructor(version: number) {
    const size = version * 4 + 17
    const blank = () => Array.from({ length: size }, () => Array<boolean>(size).fill(false))
    this.size = size
    this.dark = blank()
    this.taken = blank()
    for (let i = 0; i < size; i += 1) {
      this.put(6, i, i % 2 === 0)
      this.put(i, 6, i % 2 === 0)
    }
    this.addMarks(version)
    for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) this.addRings(x, y, 4, [2, 4])
    this.addSmallPrint(version)
  }

  private put(x: number, y: number, dark: boolean): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return
    this.dark[y][x] = dark
    this.taken[y][x] = true
  }

  private addRings(x: number, y: number, radius: number, light: readonly number[]): void {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) this.put(x + dx, y + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))))
    }
  }

  /** Small targets all over, so that a camera can tell how the sheet is bent. */
  private addMarks(version: number): void {
    const { size } = this
    const count = Math.floor(version / 7) + 2
    const step = Math.ceil((size - 13) / (count * 2 - 2)) * 2
    const spots = Array.from({ length: count }, (_, i) => (i === 0 ? 6 : size - 7 - (count - 1 - i) * step))
    for (const y of spots) {
      for (const x of spots) {
        const corners = Number(x === 6 || x === size - 7) + Number(y === 6 || y === size - 7)
        if (corners < 2 || (x > 6 && y > 6)) this.addRings(x, y, 2, [1])
      }
    }
  }

  /** How to read the rest: the level of error correction, the pattern laid over the data, and the version. */
  private addSmallPrint(version: number): void {
    const { size } = this
    const format = checkBits(0b01000, 10, 0x537) ^ 0x5412
    for (let i = 0; i < 15; i += 1) {
      const dark = ((format >> i) & 1) === 1
      if (i < 8) this.put(size - 1 - i, 8, dark)
      else this.put(8, size - 15 + i, dark)
      // Once more around the first corner, stepping over the dotted lines.
      if (i < 8) this.put(8, i < 6 ? i : i + 1, dark)
      else this.put(i === 8 ? 7 : 14 - i, 8, dark)
    }
    this.put(8, size - 8, true)
    const print = checkBits(version, 12, 0x1f25)
    for (let i = 0; i < 18; i += 1) {
      const [near, far] = [Math.floor(i / 3), size - 11 + (i % 3)]
      this.put(near, far, ((print >> i) & 1) === 1)
      this.put(far, near, ((print >> i) & 1) === 1)
    }
  }

  /** Up and down in columns of two, from the right. */
  fill(bytes: readonly number[]): void {
    const { size, dark, taken } = this
    let i = 0
    for (let column = 0; column < (size - 1) / 2; column += 1) {
      // The dotted line on the left takes up a column of its own.
      const right = size - 1 - column * 2 - (column * 2 >= size - 7 ? 1 : 0)
      for (let row = 0; row < size; row += 1) {
        const y = column % 2 === 0 ? size - 1 - row : row
        for (const x of [right, right - 1]) {
          if (taken[y][x]) continue
          const bit = ((bytes[i >> 3] ?? 0) >> (7 - (i & 7))) & 1
          // A chequered pattern on top breaks up any big patch of one colour.
          dark[y][x] = (bit === 1) !== ((x + y) % 2 === 0)
          i += 1
        }
      }
    }
  }
}
