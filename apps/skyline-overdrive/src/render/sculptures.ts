import * as THREE from 'three'
import bikeFile from './sculptures/bike.bin?url'

/**
 * Unpacks the models sculpted in Blender. `art/export.py` packs them, and both sides must agree on the
 * layout: a 4-byte length, a JSON contents list, then the numbers for each piece, one byte plane at a time.
 */

/** Every moving piece of a model, each as a list of meshes from the sharpest to the simplest. */
export type Sculpture = Record<string, THREE.BufferGeometry[]>

export interface Sculptures {
  bike: Sculpture
}

interface Contents {
  low: [number, number, number]
  size: number
  pieces: Array<{ name: string; level: number; points: number; corners: number; wide: number }>
}

export async function loadSculptures(): Promise<Sculptures> {
  return { bike: unpack(await inflate(await download(bikeFile))) }
}

async function download(url: string): Promise<Uint8Array<ArrayBuffer>> {
  // The one-file build folds the models into the page as text.
  if (url.startsWith('data:')) return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`The model ${url} could not be loaded.`)
  return new Uint8Array(await answer.arrayBuffer())
}

async function inflate(packed: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const opened = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(opened).arrayBuffer())
}

export function unpack(data: Uint8Array): Sculpture {
  const length = new DataView(data.buffer, data.byteOffset).getUint32(0, true)
  const { low, size, pieces }: Contents = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length)))
  const reader = new Reader(data, 4 + length)
  const model: Sculpture = {}
  for (const { name, level, points, corners, wide } of pieces) {
    const spots = reader.steps(new Uint16Array(points * 3), points, 3)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(spots, (value, i) => low[i % 3] + (value / 65535) * size), 3))
    // Graphics cards like every row to be four bytes long, so short rows leave gaps.
    geometry.setAttribute('normal', new THREE.BufferAttribute(reader.steps(new Int8Array(points * 4), points, 3), 4, true))
    geometry.setAttribute('surface', new THREE.BufferAttribute(reader.steps(new Uint8Array(points * 4), points, 4), 4))
    geometry.setAttribute('shade', new THREE.BufferAttribute(reader.steps(new Uint8Array(points * 4), points, 1), 4, true))
    geometry.setIndex(new THREE.BufferAttribute(reader.triangles(corners, wide, points), 1))
    geometry.computeBoundingSphere()
    ;(model[name] ??= [])[level] = geometry
  }
  return model
}

class Reader {
  private readonly data: Uint8Array
  private at: number

  constructor(data: Uint8Array, at: number) {
    this.data = data
    this.at = at
  }

  /** Reads columns of numbers that were stored as zigzag steps from the row above. */
  steps<T extends Uint8Array | Int8Array | Uint16Array>(out: T, rows: number, columns: number): T {
    const { data, at } = this
    const width = out.length / rows
    const plane = rows * columns
    for (let column = 0; column < columns; column += 1) {
      let value = 0
      for (let row = 0; row < rows; row += 1) {
        let step = 0
        for (let byte = 0; byte < out.BYTES_PER_ELEMENT; byte += 1) step |= data[at + byte * plane + column * rows + row] << (8 * byte)
        value += step & 1 ? -((step + 1) >> 1) : step >> 1
        // Storing it wraps the value back into range, just as the packer did.
        out[row * width + column] = value
      }
    }
    this.at += plane * out.BYTES_PER_ELEMENT
    return out
  }

  /** Reads triangles, each corner stored as how far back it is from the newest one. 0 means a new corner. */
  triangles(corners: number, wide: number, points: number): Uint16Array | Uint32Array {
    const { data, at } = this
    const out = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
    let newest = 0
    for (let i = 0; i < corners; i += 1) {
      let back = 0
      for (let byte = 0; byte < wide; byte += 1) back |= data[at + byte * corners + i] << (8 * byte)
      out[i] = newest - back
      if (back === 0) newest += 1
    }
    this.at += corners * wide
    return out
  }
}
