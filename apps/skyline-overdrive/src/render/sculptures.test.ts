/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import * as foes from '../sim/foes'
import { ROSTER } from '../sim/roster'
import { EXHAUSTS, FRONT_AXLE, REAR_AXLE } from './bike-model'
import { lookOf, PLAYER_LOOK } from './cast'
import { RiderPose } from './pose'
import { unpackBike, unpackRider, type Sculpture } from './sculptures'
import { BONES, createSkeleton, type JointId } from './skeleton'

const open = (name: string) => inflateSync(readFileSync(new URL(`./sculptures/${name}.bin`, import.meta.url)))
const bike = unpackBike(open('bike'))
const rider = unpackRider(open('rider'))

const corners = (geometry: THREE.BufferGeometry): THREE.Vector3[] => {
  const { position } = geometry.attributes
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i))
}

const highest = ({ array }: { array: THREE.TypedArray }): number => Array.from(array).reduce((most, value) => Math.max(most, value), 0)

/** Fails if any triangle points at a corner that is not there, or any normal has lost its length. */
function expectWhole(pieces: Sculpture): void {
  for (const [name, levels] of Object.entries(pieces)) {
    for (const geometry of levels) {
      const { position, normal } = geometry.attributes
      expect(highest(geometry.index!), name).toBe(position.count - 1)
      const lengths = Array.from({ length: normal.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(normal, i).length())
      expect(lengths.filter((length) => Math.abs(length - 1) > 0.05), name).toEqual([])
    }
  }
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

  it('unpacks without damage', () => expectWhole(bike))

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

describe('the sculpted rider', () => {
  it('unpacks without damage', () => expectWhole(rider.pieces))

  it('has a helmet for everyone, simpler at each distance', () => {
    const riders = [...ROSTER, ...Object.values(foes)].filter(({ ride = 'bike' }) => ride === 'bike')
    const crests = new Set([PLAYER_LOOK, ...riders.map(lookOf)].map(({ shape }) => `crest.${shape.crest}`))
    for (const name of ['body', ...crests]) {
      const sizes = rider.pieces[name].map((geometry) => geometry.index!.count)
      expect(sizes, name).toHaveLength(3)
      expect([...sizes].sort((a, b) => b - a), name).toEqual(sizes)
    }
  })

  it('was sculpted in the pose the game rides in', () => {
    const pose = new RiderPose()
    const calm = {
      speed: 0, lean: 0, steer: 0, boosting: false, braking: false, airborne: false, parked: 0,
      attack: null, weapon: 'pipe', staggered: false, guarding: 0, cheer: 0,
    } as const
    for (let i = 0; i < 120; i += 1) pose.update(calm, 1 / 60)
    for (const [id, joint] of Object.entries(pose.joints)) {
      const [x, y, z] = rider.pose[id.replace(/[LR]$/, '')]
      const sculpted = new THREE.Vector3(/L$/.test(id) ? -x : x, y, z)
      expect(joint.distanceTo(sculpted), id as JointId).toBeLessThan(0.02)
    }
  })

  it('stays as sculpted until its bones move', () => {
    const { bones, boneInverses } = createSkeleton(rider.pose, 1)
    const still = new THREE.Matrix4()
    bones.forEach((bone, i) => {
      const moved = still.multiplyMatrices(bone.matrixWorld, boneInverses[i]).elements
      new THREE.Matrix4().elements.forEach((value, k) => expect(moved[k], BONES[i]).toBeCloseTo(value, 5))
    })
  })

  it('hangs every corner on real bones', () => {
    for (const levels of Object.values(rider.pieces)) {
      for (const { attributes: { skinIndex, skinWeight } } of levels) {
        expect(highest(skinIndex)).toBeLessThan(BONES.length)
        for (let i = 0; i < skinWeight.count; i += 1) expect(skinWeight.getX(i) + skinWeight.getY(i)).toBeCloseTo(1, 5)
      }
    }
  })

  it('keeps every painted corner inside a panel of the canvas', () => {
    const panels = Object.values(rider.canvas).map(([place]) => place)
    for (const levels of Object.values(rider.pieces)) {
      for (const { attributes: { surface, dress } } of levels) {
        for (let i = 0; i < surface.count; i += 1) {
          if (surface.getX(i) < 128) continue
          const [across, down] = [dress.getX(i), 1 - dress.getY(i)]
          expect(panels.some(([x, y, width, height]) => across > x && across < x + width && down > y && down < y + height)).toBe(true)
        }
      }
    }
  })
})
