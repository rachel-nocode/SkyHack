import * as THREE from 'three'
import { TAU } from '../sim/math'

/**
 * A tiny modelling kit. Every bike, rider, car and prop is built from these shapes in code.
 * Models face -Z, with +X to their right and +Y up.
 */

/** Brightest glow a corner can store. `art/export.py` packs the sculpted models to the same limit. */
export const BRIGHTEST = 12

/** How a patch of surface looks. `slot` picks a colour from the model's palette. */
export type Finish = readonly [slot: number, rough?: number, metal?: number, glow?: number]

/** Squeezes a finish into the four bytes that every corner carries. */
export function packFinish([slot, rough = 0.4, metal = 0, glow = 0]: Finish): number[] {
  return [slot, Math.round(rough * 255), Math.round(metal * 255), Math.round((glow / BRIGHTEST) * 255)]
}

/** One slice through a body: a rounded rectangle standing across the Z axis. */
export interface Slice {
  z: number
  y: number
  halfWidth: number
  halfHeight: number
  /** 2 is an ellipse, 4 and up is a soft box. */
  square?: number
  /** Positive makes the top narrower than the bottom. */
  taper?: number
  x?: number
}

export interface GridOptions {
  /** Joins the last column to the first. */
  loop?: boolean
  capStart?: boolean
  capEnd?: boolean
}

/** Picks two bones for a point, and how much the second one pulls (0 to 1). */
export type Skin = (point: THREE.Vector3) => readonly [first: number, second: number, pull: number]

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export class Modeler {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly surfaces: number[] = []
  private readonly index: number[] = []
  private matrix = new THREE.Matrix4()
  private normalMatrix = new THREE.Matrix3()
  private flipped = false
  private surface = packFinish([0])
  private readonly skinIndex: number[] = []
  private readonly skinWeight: number[] = []
  private skin: Skin | null = null
  /** Scales how many sides round shapes get. Far-away copies are built with less. */
  readonly detail: number

  constructor(detail = 1) {
    this.detail = detail
  }

  /** How many sides to really use for a shape that would like `sides`. */
  round(sides: number): number {
    return Math.max(Math.min(sides, 5), Math.round(sides * this.detail))
  }

  paint(...finish: Finish): this {
    this.surface = packFinish(finish)
    return this
  }

  /** Ties what is drawn next to bones. A body made this way bends at the joints. */
  bind(skin: Skin | number): this {
    this.skin = typeof skin === 'number' ? () => [skin, skin, 0] : skin
    return this
  }

  /** Runs `draw` with an extra transform applied. */
  at(transform: THREE.Matrix4, draw: () => void): this {
    const before = this.matrix
    const wasFlipped = this.flipped
    this.setMatrix(before.clone().multiply(transform))
    draw()
    this.setMatrix(before)
    this.flipped = wasFlipped
    return this
  }

  move(x: number, y: number, z: number, draw: () => void): this {
    return this.at(new THREE.Matrix4().makeTranslation(x, y, z), draw)
  }

  /** Where a point of the space being drawn in ends up in the finished model. */
  spot(x: number, y: number, z: number): THREE.Vector3 {
    return v(x, y, z).applyMatrix4(this.matrix)
  }

  /** Position plus rotation in radians (X, then Y, then Z). */
  place(position: [number, number, number], rotation: [number, number, number], draw: () => void): this {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))
    return this.at(new THREE.Matrix4().compose(v(...position), turn, v(1, 1, 1)), draw)
  }

  /** Draws the right side, then its mirror image on the left. */
  mirror(draw: (side: 1 | -1) => void): this {
    draw(1)
    return this.at(new THREE.Matrix4().makeScale(-1, 1, 1), () => draw(-1))
  }

  /** A sheet of points, smooth shaded. The base for every other round shape. */
  grid(rows: THREE.Vector3[][], { loop = false, capStart = false, capEnd = false }: GridOptions = {}): this {
    const height = rows.length
    const width = rows[0].length
    const wrap = (j: number) => (loop ? (j + width) % width : Math.max(0, Math.min(width - 1, j)))
    const base = this.positions.length / 3
    const du = v(0, 0, 0)
    const dv = v(0, 0, 0)
    const normal = v(0, 0, 0)
    for (let i = 0; i < height; i += 1) {
      for (let j = 0; j < width; j += 1) {
        du.subVectors(rows[i][wrap(j + 1)], rows[i][wrap(j - 1)])
        dv.subVectors(rows[Math.min(height - 1, i + 1)][j], rows[Math.max(0, i - 1)][j])
        normal.crossVectors(du, dv)
        if (normal.lengthSq() < 1e-12) normal.copy(rows[i][j]).sub(center(rows[i])).add(v(0, 1e-6, 0))
        this.vertex(rows[i][j], normal.normalize())
      }
    }
    const columns = loop ? width : width - 1
    for (let i = 0; i < height - 1; i += 1) {
      for (let j = 0; j < columns; j += 1) {
        const a = base + i * width + j
        const b = base + i * width + wrap(j + 1)
        this.quad(a, b, b + width, a + width)
      }
    }
    if (capStart) this.cap(rows[0], rows[1], true)
    if (capEnd) this.cap(rows[height - 1], rows[height - 2], false)
    return this
  }

  /** Skins a body over a list of slices, front to back or back to front. */
  loft(slices: Slice[], sides = 20, caps = true): this {
    const around = this.round(sides)
    const rows = slices.map((slice) =>
      Array.from({ length: around }, (_, j) => slicePoint(slice, (j / around) * TAU)))
    // Keep faces pointing outwards whichever way the slices were listed.
    if (slices[slices.length - 1].z < slices[0].z) rows.reverse()
    return this.grid(rows, { loop: true, capStart: caps, capEnd: caps })
  }

  tube(path: THREE.Vector3[], radius: number | number[], sides = 8, caps = true): this {
    const frames = pathFrames(path)
    const around = this.round(sides)
    const rows = path.map((point, i) => {
      const r = typeof radius === 'number' ? radius : radius[i]
      const { side, up } = frames[i]
      return Array.from({ length: around }, (_, j) => {
        const angle = (j / around) * TAU
        return point.clone().addScaledVector(side, Math.cos(angle) * r).addScaledVector(up, Math.sin(angle) * r)
      })
    })
    return this.grid(rows, { loop: true, capStart: caps, capEnd: caps })
  }

  rod(from: [number, number, number], to: [number, number, number], radius: number | [number, number], sides = 8): this {
    return this.tube([v(...from), v(...to)], radius as number | number[], sides)
  }

  /** Spins a profile of [radius, x] points around the X axis. For wheels, discs and cans. */
  spin(profile: Array<[number, number]>, sides = 28): this {
    const around = this.round(sides)
    const rows = Array.from({ length: around + 1 }, (_, i) => {
      const angle = (i / around) * TAU
      return profile.map(([r, x]) => v(x, Math.sin(angle) * r, Math.cos(angle) * r))
    })
    return this.grid(rows)
  }

  box(width: number, height: number, depth: number): this {
    const x = width / 2
    const y = height / 2
    const z = depth / 2
    const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => this.face([a, b, c, d])
    face(v(-x, y, z), v(x, y, z), v(x, y, -z), v(-x, y, -z))
    face(v(-x, -y, -z), v(x, -y, -z), v(x, -y, z), v(-x, -y, z))
    face(v(-x, -y, z), v(x, -y, z), v(x, y, z), v(-x, y, z))
    face(v(x, -y, -z), v(-x, -y, -z), v(-x, y, -z), v(x, y, -z))
    face(v(x, -y, z), v(x, -y, -z), v(x, y, -z), v(x, y, z))
    face(v(-x, -y, -z), v(-x, -y, z), v(-x, y, z), v(-x, y, -z))
    return this
  }

  ball(radius: number | [number, number, number], rings = 12, sides = 16): this {
    const [rx, ry, rz] = typeof radius === 'number' ? [radius, radius, radius] : radius
    const up = this.round(rings)
    const around = this.round(sides)
    const rows = Array.from({ length: up + 1 }, (_, i) => {
      const lat = (i / up - 0.5) * Math.PI
      return Array.from({ length: around }, (_, j) => {
        const lon = (j / around) * TAU
        return v(Math.cos(lat) * Math.cos(lon) * rx, Math.sin(lat) * ry, -Math.cos(lat) * Math.sin(lon) * rz)
      })
    })
    return this.grid(rows, { loop: true })
  }

  /** A flat polygon, listed anticlockwise as seen from the front. */
  face(points: THREE.Vector3[]): this {
    const normal = v(0, 0, 0)
      .crossVectors(points[1].clone().sub(points[0]), points[points.length - 1].clone().sub(points[0]))
      .normalize()
    const base = this.positions.length / 3
    for (const point of points) this.vertex(point, normal)
    for (let i = 1; i < points.length - 1; i += 1) this.triangle(base, base + i, base + i + 1)
    return this
  }

  /** A flat outline in the ZY plane, given thickness along X. For fairings, brackets and signs. */
  plate(outline: Array<[number, number]>, thickness: number): this {
    const half = thickness / 2
    const right = outline.map(([z, y]) => v(half, y, z))
    const left = outline.map(([z, y]) => v(-half, y, z))
    const area = outline.reduce((sum, [z, y], i) => {
      const [nz, ny] = outline[(i + 1) % outline.length]
      return sum + (z * ny - nz * y)
    }, 0)
    // Looking along -X from the right, +Z runs left to right mirrored, so check the winding.
    if (area > 0) {
      right.reverse()
      left.reverse()
    }
    this.face(right)
    this.face([...left].reverse())
    for (let i = 0; i < right.length; i += 1) {
      const j = (i + 1) % right.length
      this.face([right[j], right[i], left[i], left[j]])
    }
    return this
  }

  get vertexCount(): number {
    return this.positions.length / 3
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('surface', new THREE.Uint8BufferAttribute(this.surfaces, 4))
    if (this.skinIndex.length > 0) {
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndex, 4))
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeight, 4))
    }
    geometry.setIndex(this.index)
    geometry.computeBoundingSphere()
    return geometry
  }

  private setMatrix(matrix: THREE.Matrix4): void {
    this.matrix = matrix
    this.normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix)
    this.flipped = matrix.determinant() < 0
  }

  private vertex(point: THREE.Vector3, normal: THREE.Vector3): void {
    const p = point.clone().applyMatrix4(this.matrix)
    const n = normal.clone().applyMatrix3(this.normalMatrix).normalize()
    this.positions.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.surfaces.push(...this.surface)
    if (!this.skin) return
    const [first, second, pull] = this.skin(p)
    this.skinIndex.push(first, second, 0, 0)
    this.skinWeight.push(1 - pull, pull, 0, 0)
  }

  private quad(a: number, b: number, c: number, d: number): void {
    this.triangle(a, b, c)
    this.triangle(a, c, d)
  }

  private triangle(a: number, b: number, c: number): void {
    if (this.flipped) this.index.push(a, c, b)
    else this.index.push(a, b, c)
  }

  private cap(ring: THREE.Vector3[], neighbour: THREE.Vector3[], atStart: boolean): void {
    const middle = center(ring)
    const normal = middle.clone().sub(center(neighbour)).normalize()
    const base = this.positions.length / 3
    this.vertex(middle, normal)
    for (const point of ring) this.vertex(point, normal)
    for (let j = 0; j < ring.length; j += 1) {
      const a = base + 1 + j
      const b = base + 1 + ((j + 1) % ring.length)
      if (atStart) this.triangle(base, b, a)
      else this.triangle(base, a, b)
    }
  }
}

/** A heart, `size` metres wide, as an outline for `plate`. */
export function heartOutline(size: number, points = 28): Array<[number, number]> {
  return Array.from({ length: points }, (_, i) => {
    const t = (i / points) * TAU
    const wide = 16 * Math.sin(t) ** 3
    const high = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    return [(wide / 32) * size, ((high + 2.5) / 32) * size]
  })
}

function center(points: THREE.Vector3[]): THREE.Vector3 {
  return points.reduce((sum, point) => sum.add(point), v(0, 0, 0)).multiplyScalar(1 / points.length)
}

function slicePoint({ z, y, halfWidth, halfHeight, square = 2, taper = 0, x = 0 }: Slice, angle: number): THREE.Vector3 {
  const bend = (value: number) => Math.sign(value) * Math.pow(Math.abs(value), 2 / square)
  const up = bend(Math.sin(angle))
  return v(x + bend(Math.cos(angle)) * halfWidth * (1 - taper * up), y + up * halfHeight, z)
}

/** Axes across a path that twist as little as possible. */
function pathFrames(path: THREE.Vector3[]): Array<{ side: THREE.Vector3; up: THREE.Vector3 }> {
  let up = v(0, 1, 0)
  return path.map((_, i) => {
    const ahead = path[Math.min(path.length - 1, i + 1)]
    const behind = path[Math.max(0, i - 1)]
    const along = ahead.clone().sub(behind).normalize()
    if (Math.abs(along.dot(up)) > 0.95) up = Math.abs(along.y) > 0.9 ? v(0, 0, 1) : v(0, 1, 0)
    const side = v(0, 0, 0).crossVectors(up, along).normalize()
    up = v(0, 0, 0).crossVectors(along, side).normalize()
    return { side, up: up.clone() }
  })
}
