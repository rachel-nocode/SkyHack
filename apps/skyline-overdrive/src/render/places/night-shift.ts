import * as THREE from 'three'
import { clamp } from '../../sim/math'
import { air } from '../atmosphere'
import { roadMatrix } from '../ribbon'
import { RoadGlow } from '../road-glow'
import type { Sculpture } from '../sculptures'
import type { Site } from './site'

/** The people who have been up all night, waiting beside a stretcher for what is in the box. They are sculpted in `art/staff.py`. */

/** The colours come in the same order in `art/staff.py`: cotton, scrubs, three shades of skin, paper and hair. */
export const CLINIC_COLORS = ['#f2efe8', '#3b959c', '#303c58', '#dfa381', '#96603f', '#5c3b2c', '#a5dbe6', '#29211e'] as const

interface Person {
  id: 'doctor' | 'surgeon' | 'nurse' | 'porter'
  /** Where they stand: metres to the right, and metres in front of the end of the hall. */
  at: readonly [x: number, z: number]
  /** Radians away from looking straight down the road. */
  turn: number
  tall: number
}

export const SHIFT: readonly Person[] = [
  { id: 'doctor', at: [2.1, 21.6], turn: -0.3, tall: 1.72 },
  { id: 'surgeon', at: [4.3, 17.4], turn: -0.22, tall: 1.84 },
  { id: 'nurse', at: [-1.05, 17.5], turn: 0.1, tall: 1.68 },
  { id: 'porter', at: [1.3, 15.7], turn: -0.06, tall: 1.78 },
]
const STRETCHER = { at: [0.3, 17], turn: -0.75 } as const
/** Everybody is sculpted this tall, in metres, and looks along -Z. */
export const TALL = 1.75
/** Where heads turn, and where the arm that waves does. */
export const NECK = new THREE.Vector3(0, 1.5, 0)
export const ELBOW = new THREE.Vector3(0.388, 1.478, -0.035)
const WAVE = { reach: 0.3, pace: 7.5 } as const
/** How far a head turns before the shoulders would have to follow, in radians. */
const LOOK = 0.95
/** How high the box is that everybody is looking at. */
const BOX = 1.15

/** Lets a piece turn around a joint that is not at its own origin. */
function hinge(piece: THREE.Object3D, joint: THREE.Vector3): THREE.Group {
  const pivot = new THREE.Group()
  pivot.position.copy(joint)
  piece.position.copy(joint).negate()
  return pivot.add(piece)
}

/** Puts everybody in the hall, which ends `end` metres down the road, and keeps them alive: heads follow the rider, and nobody stands quite still. */
export function nightShift(site: Site, people: Sculpture, end: number): void {
  const doors = roadMatrix(end, 0, 0, undefined, true)
  const shade = site.keep(new RoadGlow(SHIFT.length + 1))
  const put = (id: string) => site.add(people[id][0], site.surfaces.clinic, { cast: true, receive: true })
  const place = (thing: THREE.Object3D, [x, z]: Person['at'], turn: number) => {
    thing.applyMatrix4(doors.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI + turn).setPosition(x, 0, z)))
    return thing
  }
  shade.begin()
  place(put('stretcher'), STRETCHER.at, STRETCHER.turn)
  shade.shade(end - STRETCHER.at[1], STRETCHER.at[0], 1.3, 2.5, 0.6)
  SHIFT.forEach(({ id, at, turn, tall }, i) => {
    const person = new THREE.Group()
    const head = hinge(put(`${id}.head`), NECK)
    person.add(put(id), head)
    person.scale.setScalar(tall / TALL)
    site.group.add(place(person, at, turn))
    shade.shade(end - at[1], at[0], 0.95, 0.8, 0.8)

    const still = person.quaternion.clone()
    const inside = person.matrixWorld.clone().compose(person.position, person.quaternion, person.scale).invert()
    const box = new THREE.Vector3()
    const lean = new THREE.Quaternion()
    const sway = new THREE.Euler()
    site.everyFrame((s) => {
      const time = air.uTime.value + i * 2.4
      box.set(0, BOX, end - s).applyMatrix4(doors).applyMatrix4(inside).sub(NECK)
      const far = Math.hypot(box.x, box.z)
      head.rotation.y = clamp(Math.atan2(-box.x, -box.z) + Math.sin(time * 0.55) * 0.05, -LOOK, LOOK)
      head.rotation.x = clamp(Math.atan2(box.y, far) * 0.7 + Math.sin(time * 0.8) * 0.015, -0.4, 0.2)
      person.quaternion.copy(still).multiply(lean.setFromEuler(sway.set(Math.sin(time * 1.1) * 0.004, Math.sin(time * 0.4) * 0.02, Math.sin(time * 0.7) * 0.006)))
    })
    if (!people[`${id}.arm`]) return
    const arm = hinge(put(`${id}.arm`), ELBOW)
    person.add(arm)
    site.everyFrame(() => { arm.rotation.z = Math.sin(air.uTime.value * WAVE.pace) * WAVE.reach })
  })
  shade.end()
  site.group.add(shade.mesh)
}
