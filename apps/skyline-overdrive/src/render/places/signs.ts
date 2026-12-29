import * as THREE from 'three'
import { withAir } from '../atmosphere'
import { SIGNS, type SignId } from './sign-art'

const SIZE = 2048
const GAP = 8

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Signs of the same height stand side by side. `next` is where the free part starts. */
interface Row {
  y: number
  height: number
  next: number
}

/**
 * Every sign in sight is painted onto one canvas, so all of them draw together. A sign gets its
 * place on it the first time it is put up, because no single road shows them all.
 */
export class SignAtlas {
  readonly texture: THREE.CanvasTexture
  private readonly ctx: CanvasRenderingContext2D
  private readonly places = new Map<SignId, Rect>()
  private readonly rows: Row[] = []

  constructor(anisotropy: number) {
    const canvas = document.createElement('canvas')
    canvas.width = SIZE
    canvas.height = SIZE
    this.ctx = canvas.getContext('2d')!
    this.texture = new THREE.CanvasTexture(canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = anisotropy
  }

  find(id: SignId): Rect {
    const known = this.places.get(id)
    if (known) return known
    const { size: [width, height], paint } = SIGNS[id]
    const place = this.makeRoom(width, height)
    this.places.set(id, place)
    const { ctx } = this
    ctx.save()
    ctx.beginPath()
    ctx.rect(place.x, place.y, width, height)
    ctx.clip()
    ctx.translate(place.x, place.y)
    paint(ctx, width, height)
    ctx.restore()
    this.texture.needsUpdate = true
    return place
  }

  /** Forgets every sign, to start on another road. */
  clear(): void {
    this.places.clear()
    this.rows.length = 0
    this.ctx.clearRect(0, 0, SIZE, SIZE)
  }

  private makeRoom(width: number, height: number): Rect {
    let row = this.rows.find((entry) => entry.height === height && entry.next + width + GAP <= SIZE)
    if (!row) {
      const last = this.rows.at(-1)
      row = { y: last ? last.y + last.height + GAP : GAP, height, next: GAP }
      if (row.y + height + GAP > SIZE) throw new Error('There are too many signs on this road.')
      this.rows.push(row)
    }
    const place = { x: row.next, y: row.y, width, height }
    row.next += width + GAP
    return place
  }

  dispose(): void {
    this.texture.dispose()
  }
}

/** Collects sign faces, then builds them as one mesh. Faces point along +Z, towards oncoming riders. */
export class SignFaces {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly shine: number[] = []
  private readonly index: number[] = []
  private readonly atlas: SignAtlas

  constructor(atlas: SignAtlas) {
    this.atlas = atlas
  }

  /** `glow` is how bright the face is by itself: 0 for painted metal, 1 and up for screens. */
  add(id: SignId, matrix: THREE.Matrix4, width: number, glow: number): number {
    const rect = this.atlas.find(id)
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

export function signMaterial(atlas: SignAtlas): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: 0.55 })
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
