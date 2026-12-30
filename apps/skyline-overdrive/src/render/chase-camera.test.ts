import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Autopilot } from '../sim/autopilot'
import { SKYLINE, trackFor } from '../sim/courses'
import { Race } from '../sim/race'
import { createFrame, ROAD_HALF_WIDTH } from '../sim/track'
import { ChaseCamera, type Scene } from './chase-camera'
import { roadPoint, type RoadSpot } from './ribbon'

const FRAME = 1 / 60
const SHAPES = { wide: 16 / 9, tall: 9 / 19 }
const point = new THREE.Vector3()

/** Where a camera is on the road, worked out from its place in the world. */
function onRoad(camera: THREE.Camera, s: number) {
  const { position, right, up } = trackFor(SKYLINE).frameAt(s, createFrame())
  const from = camera.position.clone().sub(position as THREE.Vector3)
  return { x: from.dot(right as THREE.Vector3), h: from.dot(up as THREE.Vector3) }
}

/** Where a rider is on screen, from -1 to 1 both ways. */
const onScreen = (camera: THREE.Camera, { s, x, h }: RoadSpot) => roadPoint(s, x, h + 0.8, point).project(camera)

function expectInPicture(camera: THREE.Camera, spot: RoadSpot): void {
  const { x, y, z } = onScreen(camera, spot)
  expect(z).toBeLessThan(1)
  expect(Math.abs(x)).toBeLessThan(0.9)
  expect(Math.abs(y)).toBeLessThan(0.9)
}

/** Somebody riding along with nobody near them. */
const alone = (spot: RoadSpot, speed: number): Scene => ({
  subject: { spot, speed, drift: 0, lean: 0, boost: 0, overdrive: 0 }, fight: { x: 0, power: 0 }, crash: null, solids: [],
})

/** Plays a race through the camera, and calls `look` for every frame of it. */
function film(seed: number, aspect: number, look: (race: Race, chase: ChaseCamera, camera: THREE.PerspectiveCamera) => void): void {
  const race = new Race(seed)
  const pilot = new Autopilot(0.88, seed)
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 5000)
  const chase = new ChaseCamera(camera)
  while (race.phase !== 'finished') {
    race.step(FRAME, pilot.drive(race, FRAME))
    const { player, takedown, traffic: { vehicles: solids } } = race
    chase.update({
      subject: { spot: player, speed: player.v, drift: player.vx, lean: 0, boost: 0, overdrive: Number(race.overdrive.on) },
      fight: { x: 0, power: 0 },
      crash: takedown && { takedown, rider: { ...takedown.rival, h: takedown.rival.h + 0.8 }, bike: takedown.rival },
      solids,
    }, FRAME)
    if (race.phase === 'racing') look(race, chase, camera)
  }
}

describe.each(Object.entries(SHAPES))('on a %s screen', (_, aspect) => {
  it('the camera stays above the road, inside the barriers and out of the traffic', () => {
    for (const seed of [1, 5, 8, 9]) {
      film(seed, aspect, (race, chase, camera) => {
        const { x, h } = onRoad(camera, chase.at)
        expect(h).toBeGreaterThan(0.3)
        expect(Math.abs(x)).toBeLessThan(ROAD_HALF_WIDTH)
        const inside = race.traffic.vehicles.find((vehicle) => h < vehicle.height
          && Math.abs(chase.at - vehicle.s) < vehicle.halfLength && Math.abs(x - vehicle.x) < vehicle.halfWidth)
        expect(inside).toBeUndefined()
      })
    }
  })

  it('a takedown shows the crash, and ends with the player back in the picture', () => {
    let filmed = 0
    for (const seed of [1, 5, 8, 9]) {
      let ending = false
      film(seed, aspect, ({ player, takedown }, _, camera) => {
        const watching = takedown && takedown.age > 0.5 && takedown.left > 0.6
        if (watching || (ending && !takedown)) expectInPicture(camera, takedown ? takedown.rival : player)
        if (ending && !takedown) filmed += 1
        ending = takedown !== null
      })
    }
    expect(filmed).toBeGreaterThan(10)
  })

  it('the finish swings round to the rider\'s face, and never loses them on the way', () => {
    for (const x of [-7, -3, 0, 3, 7]) {
      const spot = { s: SKYLINE.length - 50, x, h: 0 }
      const speed = 50
      const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 5000)
      const chase = new ChaseCamera(camera)
      const ride = (seconds: number) => {
        for (let time = 0; time < seconds; time += FRAME) {
          spot.s += speed * FRAME
          chase.update(alone(spot, speed), FRAME)
          expectInPicture(camera, spot)
        }
      }
      ride(1)
      expect(chase.at).toBeLessThan(spot.s - 3)
      chase.switchTo('finish', false)
      ride(3.5)
      expect(chase.at).toBeGreaterThan(spot.s + 3)
    }
  })

  it('cuts to a rider who turns up somewhere else on the road, instead of flying there', () => {
    const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 5000)
    const chase = new ChaseCamera(camera)
    for (const s of [200, 2600, 900]) {
      const spot = { s, x: 1.8, h: 0 }
      chase.update(alone(spot, 50), FRAME)
      expect(Math.abs(chase.at - s)).toBeLessThan(8)
      expectInPicture(camera, spot)
    }
  })
})
