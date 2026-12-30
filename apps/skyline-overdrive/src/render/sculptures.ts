import * as THREE from 'three'
import type { RideId } from '../sim/bodies'
import { download } from './download'
import type { SuitCanvas } from './livery'
import bikeFile from './sculptures/bike.bin?url'
import carFile from './sculptures/car.bin?url'
import haulerFile from './sculptures/hauler.bin?url'
import riderFile from './sculptures/rider.bin?url'
import staffFile from './sculptures/staff.bin?url'
import tollkeeperFile from './sculptures/tollkeeper.bin?url'
import trafficFile from './sculptures/traffic.bin?url'
import type { SculptedPose } from './skeleton'

/**
 * Unpacks the models sculpted in Blender. `art/export.py` packs them, and both sides must agree on the
 * layout: a 4-byte length, a JSON contents list, then the numbers for each piece, one byte plane at a time.
 */

/** Every moving piece of a model, each as a list of meshes from the sharpest to the simplest. */
export type Sculpture = Record<string, THREE.BufferGeometry[]>

export interface RiderSculpture {
  pieces: Sculpture
  /** Where the joints were when the rider was sculpted. */
  pose: SculptedPose
  /** What each part of the painted canvas covers. */
  canvas: SuitCanvas
}

/** A building to ride through, with its floor apart from its walls. */
export interface HallSculpture {
  floor: THREE.BufferGeometry
  walls: THREE.BufferGeometry
  /** The strongest light that its picture of light can hold. */
  brightest: number
}

/** Everything with four wheels or more. */
export type MachineId = Exclude<RideId, 'bike'>

export interface Axle {
  /** Metres behind the middle. */
  z: number
  /** From the middle to the outside of the tyre. */
  outside: number
  radius: number
  steers: boolean
}

/** Lamps and vents, as [x, h, z] on the right-hand side. */
type Spot = readonly [number, number, number]

interface MachineFacts {
  axles: readonly Axle[]
  head: Spot
  tail: Spot
  /** Where it smokes once it has taken a beating. */
  hood: Spot
  /** Pipes that spit fire. */
  stacks?: readonly Spot[]
}

/** A car or a truck, standing at the origin and facing -Z. Its one wheel is a metre high, with the outside facing +X. */
export interface MachineSculpture extends MachineFacts {
  pieces: Sculpture
}

interface Contents {
  low: [number, number, number]
  size: number
  pieces: Array<{ name: string; level: number; points: number; corners: number; wide: number }>
  pose?: SculptedPose
  canvas?: SuitCanvas
  machine?: MachineFacts
  brightest?: number
}

export const MACHINES: readonly MachineId[] = ['car', 'hauler', 'rig']
const MACHINE_FILES: Record<MachineId, string> = { car: carFile, hauler: haulerFile, rig: tollkeeperFile }

export const loadBike = async (): Promise<Sculpture> => unpackPieces(await open(bikeFile))
/** Every piece is a whole vehicle. */
export const loadTraffic = async (): Promise<Sculpture> => unpackPieces(await open(trafficFile))
export const loadStaff = async (): Promise<Sculpture> => unpackPieces(await open(staffFile))
export const loadRider = async (): Promise<RiderSculpture> => unpackRider(await open(riderFile))
export const loadMachine = async (id: MachineId): Promise<MachineSculpture> => unpackMachine(await open(MACHINE_FILES[id]))

export const loadHall = async (file: string): Promise<HallSculpture> => unpackHall(await open(file))

async function open(file: string): Promise<Uint8Array> {
  const opened = new Blob([await download(file)]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(opened).arrayBuffer())
}

export const unpackPieces = (data: Uint8Array): Sculpture => unpack(data).pieces

export function unpackRider(data: Uint8Array): RiderSculpture {
  const { pieces, contents: { pose, canvas } } = unpack(data)
  if (!pose || !canvas) throw new Error('This model is not a rider.')
  return { pieces, pose, canvas }
}

export function unpackMachine(data: Uint8Array): MachineSculpture {
  const { pieces, contents: { machine } } = unpack(data)
  if (!machine) throw new Error('This model has no wheels.')
  return { pieces, ...machine }
}

export function unpackHall(data: Uint8Array): HallSculpture {
  const { pieces: { floor: [floor], walls: [walls] }, contents: { brightest } } = unpack(data)
  if (!brightest) throw new Error('This model is not a hall.')
  return { floor, walls, brightest }
}

function unpack(data: Uint8Array): { pieces: Sculpture; contents: Contents } {
  const length = new DataView(data.buffer, data.byteOffset).getUint32(0, true)
  const contents: Contents = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length)))
  const { low, size } = contents
  const reader = new Reader(data, 4 + length)
  const pieces: Sculpture = {}
  for (const { name, level, points, corners, wide } of contents.pieces) {
    const spots = reader.steps(new Uint16Array(points * 3), points, 3)
    const geometry = new THREE.BufferGeometry()
    const add = (label: string, numbers: THREE.TypedArray, width: number, share = false) =>
      geometry.setAttribute(label, new THREE.BufferAttribute(numbers, width, share))
    add('position', Float32Array.from(spots, (value, i) => low[i % 3] + (value / 65535) * size), 3)
    // Graphics cards like every row to be four bytes long, so short rows leave gaps.
    add('normal', reader.steps(new Int8Array(points * 4), points, 3), 4, true)
    add('surface', reader.steps(new Uint8Array(points * 4), points, 4), 4)
    add('shade', reader.steps(new Uint8Array(points * 4), points, 1), 4, true)
    if (contents.pose) {
      const { index, weight } = tie(reader.steps(new Uint8Array(points * 3), points, 3))
      add('skinIndex', index, 4)
      add('skinWeight', weight, 4, true)
    }
    if (contents.pose || contents.brightest) add('dress', reader.steps(new Uint16Array(points * 2), points, 2), 2, true)
    geometry.setIndex(new THREE.BufferAttribute(reader.triangles(corners, wide, points), 1))
    geometry.computeBoundingSphere()
    ;(pieces[name] ??= [])[level] = geometry
  }
  return { pieces, contents }
}

/** Each corner hangs on two bones, and follows the second one by a share of 255. The renderer wants four of each. */
function tie(carried: Uint8Array): { index: Uint8Array; weight: Uint8Array } {
  const corners = carried.length / 3
  const index = new Uint8Array(corners * 4)
  const weight = new Uint8Array(corners * 4)
  for (let i = 0; i < corners; i += 1) {
    const [first, second, share] = carried.subarray(i * 3, i * 3 + 3)
    index.set([first, second], i * 4)
    weight.set([255 - share, share], i * 4)
  }
  return { index, weight }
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
