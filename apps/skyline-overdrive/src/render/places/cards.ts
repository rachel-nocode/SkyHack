import * as THREE from 'three'

/**
 * A bucket for things that are drawn as many flat cards at once: smoke, flames, sparks and the glow around lamps.
 * Each kind of number is written down card by card, and `build` turns the lot into one shape.
 */
export class Cards {
  private readonly shape: THREE.BufferGeometry
  private readonly columns: ReadonlyArray<{ name: string; size: number; values: number[] }>

  /** `sizes` says how many numbers each card carries under each name. */
  constructor(shape: THREE.BufferGeometry, sizes: Record<string, number>) {
    this.shape = shape
    this.columns = Object.entries(sizes).map(([name, size]) => ({ name, size, values: [] }))
  }

  /** Numbers in the same order as the names. */
  add(...rows: ReadonlyArray<readonly number[]>): void {
    this.columns.forEach(({ values }, i) => values.push(...rows[i]))
  }

  get count(): number {
    const [{ size, values }] = this.columns
    return values.length / size
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setIndex(this.shape.getIndex())
    geometry.setAttribute('position', this.shape.getAttribute('position'))
    for (const { name, size, values } of this.columns) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size))
    geometry.instanceCount = this.count
    return geometry
  }
}

/** A strip of `steps` squares. It runs from -1 to 1 across, and from `low` to 1 along. */
export function strip(steps: number, low = 0): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const rows = Array.from({ length: steps + 1 }, (_, i) => low + (1 - low) * (i / steps))
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flatMap((up) => [-1, up, 0, 1, up, 0]), 3))
  geometry.setIndex(rows.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2]))
  return geometry
}
