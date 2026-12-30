import * as THREE from 'three'
import { ROAD_HALF_WIDTH } from '../sim/track'
import { createPaintMaterial, type PaintMaterial } from './materials'
import { Modeler } from './modeling'
import { onScreen, roadMatrix } from './ribbon'
import { scrap } from './shape'

interface Piece {
  live: boolean
  age: number
  s: number
  x: number
  h: number
  vs: number
  vx: number
  vh: number
  size: number
  turn: THREE.Quaternion
  spin: THREE.Vector3
}

export interface Burst {
  s: number
  x: number
  h: number
  vs: number
  vx: number
  vh: number
  count: number
  size: number
  spread: number
  color: THREE.Color
}

const LIFE = 2.6
/** The colours of a piece. The first one is the colour of whatever it broke off. */
const [PAINTED, BARE, HOT] = [0, 1, 2]
const PAINTS = ['#ffffff', '#7d858e', '#ff7426']
const step = new THREE.Quaternion()
const axis = new THREE.Vector3()
const local = new THREE.Matrix4()
const scale = new THREE.Vector3()
const nowhere = new THREE.Vector3()
const world = new THREE.Matrix4()

/** A torn scrap of fairing: a bent, tapering sheet with bare metal behind the paint, still glowing where it tore. */
function shard(): THREE.BufferGeometry {
  const m = new Modeler()
  const at = (j: number, t: number, lift: number) => {
    const k = j / 3 - 0.5
    return new THREE.Vector3(k * (1 - t * 0.7) + t * 0.15, Math.sin(t * 2) * 0.2 - k * k * 0.5 + lift, (t - 0.5) * 1.3)
  }
  const sheet = (lift: number, columns: readonly number[]) => [0, 1, 2, 3].map((i) => columns.map((j) => at(j, i / 3, lift)))
  m.paint(PAINTED, 0.35, 0.2).grid(sheet(0, [0, 1, 2, 3]))
  m.paint(BARE, 0.42, 0.9).grid(sheet(-0.03, [3, 2, 1, 0]))
  m.paint(HOT, 1, 0, 3).grid(sheet(0.012, [2.72, 3.12])).grid(sheet(-0.042, [3.12, 2.72]))
  return m.build()
}

/** Bits that fly off in a crash and skitter down the road. */
export class Debris {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, PaintMaterial>
  private readonly pieces: Piece[]
  private readonly tints: THREE.InstancedBufferAttribute
  private next = 0

  constructor(capacity: number) {
    const geometry = shard()
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    geometry.setAttribute('aTint', this.tints)
    this.mesh = new THREE.InstancedMesh(geometry, createPaintMaterial(PAINTS, { motion: 0.2 }), capacity)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.pieces = Array.from({ length: capacity }, () => ({
      live: false, age: 0, s: 0, x: 0, h: 0, vs: 0, vx: 0, vh: 0, size: 0, turn: new THREE.Quaternion(), spin: new THREE.Vector3(),
    }))
  }

  burst({ s, x, h, vs, vx, vh, count, size, spread, color }: Burst): void {
    const jitter = () => (Math.random() - 0.5) * 2 * spread
    for (let i = 0; i < count; i += 1) {
      const piece = this.pieces[this.next]
      Object.assign(piece, {
        live: true, age: 0, s, x, h, vs: vs + jitter() * 1.4, vx: vx + jitter(), vh: vh + Math.random() * spread,
        size: size * (0.45 + Math.random() * 0.85),
      })
      piece.turn.random()
      piece.spin.set(jitter(), jitter(), jitter()).multiplyScalar(3)
      this.tints.setXYZ(this.next, color.r, color.g, color.b)
      this.next = (this.next + 1) % this.pieces.length
    }
    this.tints.needsUpdate = true
  }

  update(dt: number): void {
    let any = false
    this.pieces.forEach((piece, i) => {
      if (piece.live) this.move(piece, dt)
      any ||= piece.live
      const shrink = piece.live ? piece.size * Math.min(1, (LIFE - piece.age) * 3) : 0
      local.compose(nowhere, piece.turn, scale.setScalar(Math.max(1e-4, shrink)))
      this.mesh.setMatrixAt(i, roadMatrix(piece.s, piece.x, piece.h, world).multiply(local))
    })
    this.mesh.visible = any
    this.mesh.instanceMatrix.needsUpdate = true
  }

  private move(piece: Piece, dt: number): void {
    piece.age += dt
    piece.live = piece.age < LIFE
    piece.vh -= 17 * dt
    piece.s += piece.vs * dt
    piece.x += piece.vx * dt
    piece.h += piece.vh * dt
    const speed = piece.spin.length()
    if (speed > 0.01) piece.turn.premultiply(step.setFromAxisAngle(axis.copy(piece.spin).divideScalar(speed), speed * dt))
    const wall = ROAD_HALF_WIDTH - 0.1
    if (Math.abs(piece.x) > wall && Math.abs(piece.x) < wall + 0.5 && piece.h < 1) piece.vx *= -0.5
    if (piece.h > 0.05 || onScreen.track.overGap(piece.s) || Math.abs(piece.x) > ROAD_HALF_WIDTH + 0.6) return
    piece.h = 0.05
    piece.vh = Math.abs(piece.vh) * 0.38
    piece.vs *= 0.8
    piece.vx *= 0.8
    piece.spin.multiplyScalar(0.7)
  }

  clear(): void {
    for (const piece of this.pieces) piece.live = false
  }

  dispose(): void {
    scrap(this.mesh)
  }
}
