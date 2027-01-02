/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { BODIES } from '../sim/bodies'
import * as foes from '../sim/foes'
import { ROSTER } from '../sim/roster'
import { ROAD_HALF_WIDTH } from '../sim/track'
import { VEHICLE_SHAPES } from '../sim/traffic'
import { EXHAUSTS, FRONT_AXLE, REAR_AXLE } from './bike-model'
import { lookOf, PLAYER_LOOK } from './cast'
import { Figure } from './figure'
import { ELBOW, NECK, SHIFT, TALL } from './places/night-shift'
import { RiderPose } from './pose'
import { MACHINES, unpackHall, unpackMachine, unpackPieces, unpackRider, type MachineId, type Sculpture } from './sculptures'
import { BONES, createSkeleton, type JointId } from './skeleton'

const open = (name: string, shelf = 'sculptures') => inflateSync(readFileSync(new URL(`./${shelf}/${name}.bin`, import.meta.url)))
const bike = unpackPieces(open('bike'))
const rider = unpackRider(open('rider'))
const MACHINE_FILES: Record<MachineId, string> = { car: 'car', hauler: 'hauler', rig: 'tollkeeper' }

const corners = (geometry: THREE.BufferGeometry): THREE.Vector3[] => {
  const { position } = geometry.attributes
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i))
}

/** How far it is from this spot to the nearest corner. */
const farFrom = (geometry: THREE.BufferGeometry, spot: THREE.Vector3): number => Math.min(...corners(geometry).map((corner) => corner.distanceTo(spot)))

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

/** Fails unless each of these pieces comes in three versions, every one simpler than the last. */
function expectSimpler(pieces: Sculpture, names = Object.keys(pieces)): void {
  for (const name of names) {
    const sizes = pieces[name].map((geometry) => geometry.index!.count)
    expect(sizes, name).toHaveLength(3)
    expect([...sizes].sort((a, b) => b - a), name).toEqual(sizes)
  }
}

/** Fails if a vehicle is not as big as the rules say. Horns, mirrors and spikes may stick out a little. */
function expectToFill(geometry: THREE.BufferGeometry, { halfWidth, halfLength, height }: Record<'halfWidth' | 'halfLength' | 'height', number>): void {
  const { min, max } = new THREE.Box3().setFromPoints(corners(geometry))
  for (const [size, room] of [[max.x, halfWidth], [-min.x, halfWidth], [max.z, halfLength], [-min.z, halfLength], [max.y, height]]) {
    expect(size).toBeGreaterThan(room * 0.88)
    expect(size).toBeLessThan(room + 0.55)
  }
}

describe('the sculpted bike', () => {
  it('has every piece the game moves, simpler at each distance', () => {
    expectSimpler(bike, ['body', 'steering', 'front.tyre', 'front.spokes', 'rear.tyre', 'rear.spokes'])
    // Brake discs are too small to see from far away.
    for (const name of ['front.disc', 'rear.disc']) expect(bike[name], name).toHaveLength(2)
  })

  it('unpacks without damage', () => expectWhole(bike))

  it('matches the measurements the game rides by', () => {
    for (const [name, axle] of [['front.tyre', FRONT_AXLE], ['rear.tyre', REAR_AXLE]] as const) {
      const radius = Math.max(...corners(bike[name][0]).map(({ y, z }) => Math.hypot(y, z)))
      expect(radius, name).toBeCloseTo(axle.y, 2)
    }
    for (const tip of EXHAUSTS) expect(farFrom(bike.body[0], tip)).toBeLessThan(0.05)
  })
})

describe('the sculpted rider', () => {
  it('unpacks without damage', () => expectWhole(rider.pieces))

  it('has a helmet for everyone, simpler at each distance', () => {
    const riders = [...ROSTER, ...Object.values(foes)].filter(({ ride = 'bike' }) => ride === 'bike')
    const crests = new Set([PLAYER_LOOK, ...riders.map(lookOf)].map(({ shape }) => `crest.${shape.crest}`))
    expectSimpler(rider.pieces, ['body', ...crests])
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

  // New riders come with every ride, all day long at an event. What one of them leaves behind piles up.
  it('leaves nothing on the graphics card when somebody goes home', () => {
    const figure = new Figure(PLAYER_LOOK, rider, new THREE.Texture(), 0)
    // The renderer keeps the bones in a picture. It makes it when it first draws them.
    const { boneTexture } = figure.meshes[0].skeleton.computeBoneTexture()
    const gone = vi.fn()
    for (const thing of [boneTexture!, figure.paint]) thing.addEventListener('dispose', gone)
    figure.dispose()
    expect(gone).toHaveBeenCalledTimes(2)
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

describe.each(MACHINES)('the sculpted %s', (id) => {
  const { pieces, axles, head, tail, hood, stacks = [] } = unpackMachine(open(MACHINE_FILES[id]))
  const { halfWidth, halfLength, height } = BODIES[id]

  it('unpacks without damage', () => expectWhole(pieces))

  it('has every piece the game moves, simpler at each distance', () => {
    expect(Object.keys(pieces).sort()).toEqual(id === 'rig' ? ['body', 'tank', 'wheel'] : ['body', 'wheel'])
    expectSimpler(pieces)
  })

  it('fills the room the rules give it', () => expectToFill(pieces.body[0], BODIES[id]))

  it('stands on its wheels, with its lamps at the right ends', () => {
    const { min, max } = new THREE.Box3().setFromPoints(corners(pieces.wheel[0]))
    expect(max.y - min.y).toBeCloseTo(1, 1)
    expect(min.y).toBeCloseTo(-0.5, 1)
    expect(axles.some((axle) => axle.steers)).toBe(true)
    for (const { z, outside } of axles) {
      expect(Math.abs(z)).toBeLessThan(halfLength)
      expect(outside).toBeLessThanOrEqual(halfWidth)
    }
    expect(head[2]).toBeLessThan(0)
    expect(tail[2]).toBeGreaterThan(0)
    for (const [x, h, z] of [head, tail, hood, ...stacks]) {
      expect(Math.abs(x)).toBeLessThan(halfWidth)
      expect(h).toBeLessThan(height + 0.1)
      expect(Math.abs(z)).toBeLessThan(halfLength + 0.1)
    }
  })
})

describe('the sculpted traffic', () => {
  const traffic = unpackPieces(open('traffic'))

  it('unpacks without damage', () => expectWhole(traffic))

  it('has every vehicle, simpler at each distance', () => {
    expect(Object.keys(traffic).sort()).toEqual(['ambulance', 'ambulance.beacons', ...Object.keys(VEHICLE_SHAPES)].sort())
    expectSimpler(traffic)
  })

  it.each(Object.entries(VEHICLE_SHAPES))('fills the room the rules give a %s', (kind, room) => {
    for (const geometry of traffic[kind]) {
      expectToFill(geometry, room)
      // It stands on the road, not in it.
      expect(Math.abs(new THREE.Box3().setFromPoints(corners(geometry)).min.y)).toBeLessThan(0.1)
    }
  })
})

describe('the hall of the hospital', () => {
  const { floor, walls } = unpackHall(open('hospital', 'halls'))

  it('unpacks without damage', () => expectWhole({ floor: [floor], walls: [walls] }))

  it('has a flat floor that is level with the road, and wider', () => {
    const { min, max } = new THREE.Box3().setFromPoints(corners(floor))
    expect(Math.max(Math.abs(min.y), Math.abs(max.y))).toBeLessThan(0.01)
    expect(Math.min(-min.x, max.x)).toBeGreaterThan(ROAD_HALF_WIDTH)
  })

  it('finds the light of every corner on its picture of light', () => {
    for (const { attributes: { dress } } of [floor, walls]) {
      const places = Array.from(dress.array)
      expect(places.every((place) => place >= 0 && place <= 65535)).toBe(true)
      // The whole picture is used, not one little spot of it.
      for (const side of [0, 1]) expect(highest({ array: Float32Array.from(places.filter((_, i) => i % 2 === side)) })).toBeGreaterThan(20000)
    }
  })
})

describe('the night shift', () => {
  const staff = unpackPieces(open('staff'))

  it('unpacks without damage', () => expectWhole(staff))

  it.each(SHIFT)('has a $id who stands on the floor, as tall as the game thinks', ({ id }) => {
    const { min, max } = new THREE.Box3().setFromPoints([id, `${id}.head`].flatMap((name) => corners(staff[name][0])))
    expect(Math.abs(min.y)).toBeLessThan(0.01)
    expect(Math.abs(max.y - TALL)).toBeLessThan(0.05)
  })

  it('turns heads and arms where they are joined to a body', () => {
    for (const { id } of SHIFT) {
      for (const [name, joint] of [['head', NECK], ['arm', ELBOW]] as const) {
        const piece = staff[`${id}.${name}`]
        if (!piece) continue
        for (const [geometry] of [piece, staff[id]]) expect(farFrom(geometry, joint), `${id}.${name}`).toBeLessThan(0.1)
      }
    }
  })
})
