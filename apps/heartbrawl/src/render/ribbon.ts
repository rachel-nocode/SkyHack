import * as THREE from 'three'
import { SKYLINE, trackFor } from '../sim/courses'
import { createFrame, type Track } from '../sim/track'
import { packFinish, type Finish } from './modeling'

/** Helpers for putting things on, and sweeping shapes along, the road. */

/** Only one road is ever on screen, so everything that draws shares it, the same way it all shares the light. */
export const onScreen = { track: trackFor(SKYLINE) }

export function layRoad(track: Track): void {
  onScreen.track = track
}

const frame = createFrame()
const right = new THREE.Vector3()
const up = new THREE.Vector3()
const back = new THREE.Vector3()

/** World matrix for something standing on the road at (s, x, h), facing along it. */
export function roadMatrix(s: number, x: number, h: number, out = new THREE.Matrix4(), upright = false): THREE.Matrix4 {
  onScreen.track.frameAt(s, frame)
  const { position } = frame
  right.copy(frame.right as THREE.Vector3)
  up.copy(frame.up as THREE.Vector3)
  back.copy(frame.forward as THREE.Vector3).negate()
  const px = position.x + right.x * x + up.x * h
  const py = position.y + right.y * x + up.y * h
  const pz = position.z + right.z * x + up.z * h
  if (upright) {
    up.set(0, 1, 0)
    back.y = 0
    back.normalize()
    right.crossVectors(up, back)
  }
  return out.makeBasis(right.normalize(), up.normalize(), back.normalize()).setPosition(px, py, pz)
}

export function roadPoint(s: number, x: number, h: number, out = new THREE.Vector3()): THREE.Vector3 {
  const { position, right: r, up: u } = onScreen.track.frameAt(s, frame)
  return out.set(
    position.x + r.x * x + u.x * h,
    position.y + r.y * x + u.y * h,
    position.z + r.z * x + u.z * h,
  )
}

export interface RoadSpot {
  s: number
  x: number
  h: number
}

/** The other way round: finds where on the road a world point is, starting from a nearby guess. */
export function roadSpot(point: THREE.Vector3, guess: number, out: RoadSpot): RoadSpot {
  out.s = guess
  for (let pass = 0; pass < 2; pass += 1) {
    const { position, forward } = onScreen.track.frameAt(out.s, frame)
    out.s += (point.x - position.x) * forward.x + (point.y - position.y) * forward.y + (point.z - position.z) * forward.z
  }
  const { position, right: r, up: u } = onScreen.track.frameAt(out.s, frame)
  const dx = point.x - position.x
  const dy = point.y - position.y
  const dz = point.z - position.z
  out.x = dx * r.x + dy * r.y + dz * r.z
  out.h = dx * u.x + dy * u.y + dz * u.z
  return out
}

export interface SweepPart {
  /** Outline across the road, as [x, h] pairs. Left to right gives an upward face. */
  outline: ReadonlyArray<readonly [number, number]>
  /** Only used with the paint materials. */
  surface?: Finish
  smooth?: boolean
}

/** Pulls outlines along the road between two distances. */
export function sweep(parts: SweepPart[], from: number, to: number, step: number): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const surfaces: number[] = []
  const index: number[] = []
  const count = Math.max(1, Math.round((to - from) / step))
  const point = new THREE.Vector3()

  for (const { outline, surface } of parts) {
    const packed = packFinish(surface ?? [0, 0.8])
    let across = 0
    for (let k = 0; k < outline.length - 1; k += 1) {
      const [ax, ah] = outline[k]
      const [bx, bh] = outline[k + 1]
      const width = Math.hypot(bx - ax, bh - ah)
      const nx = -(bh - ah) / width
      const nh = (bx - ax) / width
      const base = positions.length / 3
      for (let i = 0; i <= count; i += 1) {
        const s = from + ((to - from) * i) / count
        const { right: r, up: u } = onScreen.track.frameAt(s, frame)
        for (const [x, h, offset] of [[ax, ah, 0], [bx, bh, width]] as const) {
          roadPoint(s, x, h, point)
          positions.push(point.x, point.y, point.z)
          normals.push(r.x * nx + u.x * nh, r.y * nx + u.y * nh, r.z * nx + u.z * nh)
          uvs.push(across + offset, s)
          surfaces.push(...packed)
        }
      }
      for (let i = 0; i < count; i += 1) {
        const a = base + i * 2
        // a, a+1 across; a+2, a+3 further along the road.
        index.push(a, a + 1, a + 3, a, a + 3, a + 2)
      }
      across += width
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('surface', new THREE.Uint8BufferAttribute(surfaces, 4))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  return geometry
}

export function eachChunk(length: number, visit: (from: number, to: number) => void): void {
  const { start, end, paved } = onScreen.track
  const last = Math.min(end - 4, paved)
  for (let from = start + 4; from < last; from += length) visit(from, Math.min(from + length, last))
}

export interface Placement {
  s: number
  matrix: THREE.Matrix4
  tint?: THREE.Color
}

/**
 * Hundreds of copies of one model along the course. Only the ones near the camera are drawn,
 * so the cost stays flat however long the road is.
 */
export class RoadCopies {
  readonly mesh: THREE.InstancedMesh
  private readonly placements: Placement[]
  private readonly tints: THREE.InstancedBufferAttribute
  private readonly behind: number
  private readonly ahead: number
  private start = -1
  private end = -1

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, placements: Placement[], ahead = 700, behind = 60) {
    this.placements = [...placements].sort((a, b) => a.s - b.s)
    this.ahead = ahead
    this.behind = behind
    const capacity = this.mostInView()
    this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity))
    this.mesh.frustumCulled = false
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 3).fill(0.5), 3)
    geometry.setAttribute('aTint', this.tints)
  }

  update(s: number): void {
    const { placements } = this
    let start = Math.max(0, this.start)
    while (start > 0 && placements[start - 1].s >= s - this.behind) start -= 1
    while (start < placements.length && placements[start].s < s - this.behind) start += 1
    let end = Math.max(start, this.end)
    while (end > start && placements[end - 1].s > s + this.ahead) end -= 1
    while (end < placements.length && placements[end].s <= s + this.ahead) end += 1
    if (start === this.start && end === this.end) return
    this.start = start
    this.end = end
    for (let i = start; i < end; i += 1) {
      this.mesh.setMatrixAt(i - start, placements[i].matrix)
      const { tint } = placements[i]
      if (tint) this.tints.setXYZ(i - start, tint.r, tint.g, tint.b)
    }
    this.mesh.count = end - start
    this.mesh.instanceMatrix.needsUpdate = true
    this.tints.needsUpdate = true
  }

  private mostInView(): number {
    let most = 0
    let start = 0
    this.placements.forEach((placement, end) => {
      while (this.placements[start].s < placement.s - this.ahead - this.behind) start += 1
      most = Math.max(most, end - start + 1)
    })
    return most
  }
}
