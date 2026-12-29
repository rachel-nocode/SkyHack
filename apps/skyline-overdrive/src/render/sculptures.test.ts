/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { EXHAUSTS, FRONT_AXLE, REAR_AXLE } from './bike-model'
import { unpack } from './sculptures'

const bike = unpack(inflateSync(readFileSync(new URL('./sculptures/bike.bin', import.meta.url))))

const corners = (geometry: THREE.BufferGeometry): THREE.Vector3[] => {
  const { position } = geometry.attributes
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i))
}

describe('the sculpted bike', () => {
  it('has every piece the game moves, simpler at each distance', () => {
    const pieces = ['body', 'steering', 'front.tyre', 'front.spokes', 'rear.tyre', 'rear.spokes']
    for (const name of pieces) {
      const sizes = bike[name].map((geometry) => geometry.index!.count)
      expect(sizes, name).toHaveLength(3)
      expect([...sizes].sort((a, b) => b - a), name).toEqual(sizes)
    }
    // Brake discs are too small to see from far away.
    for (const name of ['front.disc', 'rear.disc']) expect(bike[name], name).toHaveLength(2)
  })

  it('unpacks without damage', () => {
    for (const [name, levels] of Object.entries(bike)) {
      for (const geometry of levels) {
        const { position, normal } = geometry.attributes
        const highest = Array.from(geometry.index!.array).reduce((most, corner) => Math.max(most, corner), 0)
        expect(highest, name).toBe(position.count - 1)
        const lengths = Array.from({ length: normal.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(normal, i).length())
        expect(lengths.filter((length) => Math.abs(length - 1) > 0.05), name).toEqual([])
      }
    }
  })

  it('matches the measurements the game rides by', () => {
    for (const [name, axle] of [['front.tyre', FRONT_AXLE], ['rear.tyre', REAR_AXLE]] as const) {
      const radius = Math.max(...corners(bike[name][0]).map(({ y, z }) => Math.hypot(y, z)))
      expect(radius, name).toBeCloseTo(axle.y, 2)
    }
    for (const tip of EXHAUSTS) {
      const nearest = Math.min(...corners(bike.body[0]).map((corner) => corner.distanceTo(tip)))
      expect(nearest).toBeLessThan(0.05)
    }
  })
})
