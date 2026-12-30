import * as THREE from 'three'
import type { WeaponId } from '../sim/moves'
import { createRider, type Rider } from '../sim/rider'
import type { BikeAct } from './act'
import { air } from './atmosphere'
import { hide, PHOTO, type Photo } from './photo'
import { onScreen, roadPoint } from './ribbon'
import type { RoadGlow } from './road-glow'
import type { Stage } from './stage'

/** How the poster photo is staged. Places are metres along the road from the rider, metres to the side, and height. */
const POSE = {
  /** Metres beyond the line, so the chequers run under the back wheel. */
  past: 3,
  from: [5, 3, 0.38],
  to: [0.3, 0, 1.2],
  fov: 38.5,
  /** The street lamps come over to light the rider: one in front, two behind for a bright outline, one above. */
  lamps: [
    { at: [3, 3.6, 4.6], power: 420 }, { at: [-2.6, -2.2, 5], power: 500 },
    { at: [-3, 3, 5], power: 260 }, { at: [0, 0, 9], power: 60 },
  ],
  /** Blurs the road a little, so the bike looks fast. */
  rush: 0.3,
} as const

const POINT = new THREE.Vector3()
const FOCUS = new THREE.Vector3()

/**
 * The rider's portrait for the poster, staged at the finish line with nobody else in the way. It borrows the
 * player's own model and the world around it, so take it just before an ordinary frame, which puts it all back.
 */
export function takePortrait(stage: Stage, glow: RoadGlow, act: BikeAct, others: readonly THREE.Object3D[], weapon: WeaponId): Photo {
  const { world, post: { lens } } = stage
  const { actor: racer } = act
  const rider: Rider = { ...createRider(0, 100, weapon), s: onScreen.track.course.length + POSE.past, v: 46 }
  const place = ([along, x, h]: readonly [number, number, number], out: THREE.Vector3) => roadPoint(rider.s + along, x, h, out)
  const camera = new THREE.PerspectiveCamera(POSE.fov, PHOTO.width / PHOTO.height, 0.12, 4200)
  place(POSE.from, camera.position)
  camera.lookAt(place(POSE.to, POINT))

  act.clear()
  act.boost = 0
  racer.pose.hand = 1
  racer.setDistance(camera.position.distanceTo(place([0, 0, 1], POINT)))
  // Long enough for the arm to come all the way up.
  for (let time = 0; time < 1; time += 1 / 60) {
    racer.update(rider, { boosting: false, braking: false, steer: 0, guarding: false, cheer: 1, blaze: 0, time, pace: 1 }, 1 / 60)
  }

  world.update(place([0, 0, 0], FOCUS), camera.position, rider.s, 0)
  world.clearSky()
  glow.begin()
  act.lightRoad(rider, glow)
  glow.end()
  POSE.lamps.forEach(({ at, power }, i) => {
    const { x, y, z } = place(at, POINT)
    air.uLamps.value[i].set(x, y, z, power)
  })
  air.uRush.value = POSE.rush
  // Whatever overdrive was doing to the world a moment ago, the photo shows its true colours.
  air.uChill.value = 0
  Object.assign(lens, { rush: 0, hurt: 0, flash: 0, saturation: 1 })
  lens.focus.set(0.5, 0.5)

  const bringBack = hide(others)
  racer.group.visible = true
  const photo = stage.photograph(camera, racer.group)
  bringBack()
  return photo
}
