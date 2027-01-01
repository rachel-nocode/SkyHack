import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { AREAS, deliveryThrough } from '../sim/areas'
import { Autopilot } from '../sim/autopilot'
import { BODIES, isHeavy } from '../sim/bodies'
import { SKYLINE, trackFor } from '../sim/courses'
import { lerp } from '../sim/math'
import { Race } from '../sim/race'
import type { Rival } from '../sim/rival'
import { ROAD_HALF_WIDTH } from '../sim/track'
import { ChaseCamera, type Scene } from './chase-camera'
import { layRoad, roadPoint, roadSpot, type RoadSpot } from './ribbon'
import type { Solid } from './view'

const FRAME = 1 / 60
const SHAPES = { wide: 16 / 9, tall: 9 / 19 }
const point = new THREE.Vector3()

afterEach(() => layRoad(trackFor(SKYLINE)))

/** Where a camera is on the road, worked out from its place in the world. */
const eyeOf = (chase: ChaseCamera, camera: THREE.Camera): RoadSpot => roadSpot(camera.position, chase.at, { s: 0, x: 0, h: 0 })

const isInside = ({ s, x, h }: RoadSpot, { s: middle, x: across, halfLength, halfWidth, height }: Solid) =>
  h < height && Math.abs(s - middle) < halfLength && Math.abs(x - across) < halfWidth

/** True when something big is between the camera and the rider's head. */
function isHidden(eye: RoadSpot, { s, x, h }: RoadSpot, solids: readonly Solid[]): boolean {
  const between = Array.from({ length: 25 }, (_, i) => i / 24).map((t) => ({ s: lerp(eye.s, s, t), x: lerp(eye.x, x, t), h: lerp(eye.h, h + 1.2, t) }))
  return solids.some((solid) => between.some((spot) => isInside(spot, solid)))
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

/** Finds everything big on the road. The camera remembers which side of each it is on, so they are the same things in every frame. */
function bigThings(): (race: Race) => Solid[] {
  const trucks = new WeakMap<Rival, Solid>()
  return ({ rivals, traffic }) => [
    ...traffic.vehicles,
    ...rivals.filter(({ body, state }) => isHeavy(body) && state !== 'down').map((rival) => {
      const truck = Object.assign(trucks.get(rival) ?? { ...rival.body }, { s: rival.s, x: rival.x })
      trucks.set(rival, truck)
      return truck
    }),
  ]
}

/** Plays a ride through the camera, and calls `look` for every frame of it. */
function film(race: Race, aspect: number, look: (race: Race, chase: ChaseCamera, camera: THREE.PerspectiveCamera, solids: readonly Solid[]) => void): void {
  layRoad(race.track)
  const pilot = new Autopilot(0.88, race.seed)
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 5000)
  const chase = new ChaseCamera(camera)
  const find = bigThings()
  while (race.phase !== 'finished') {
    race.step(FRAME, pilot.drive(race, FRAME))
    const { player, takedown } = race
    const solids = find(race)
    chase.update({
      subject: { spot: player, speed: player.v, drift: player.vx, lean: 0, boost: 0, overdrive: Number(race.overdrive.on) },
      fight: { x: 0, power: 0 },
      crash: takedown && { takedown, rider: { ...takedown.rival, h: takedown.rival.h + 0.8 }, bike: takedown.rival },
      solids,
    }, FRAME)
    if (race.phase === 'racing') look(race, chase, camera, solids)
  }
}

describe.each(Object.entries(SHAPES))('on a %s screen', (_, aspect) => {
  it('the camera stays above the road, inside the barriers and out of the traffic', () => {
    for (const seed of [1, 5, 8, 9]) {
      film(new Race(seed), aspect, (_, chase, camera, solids) => {
        const eye = eyeOf(chase, camera)
        expect(eye.h).toBeGreaterThan(0.3)
        expect(Math.abs(eye.x)).toBeLessThan(ROAD_HALF_WIDTH)
        expect(solids.find((solid) => isInside(eye, solid))).toBeUndefined()
      })
    }
  })

  it('nobody is lost behind the boss’s truck for longer than a blink', () => {
    for (const seed of [11, 12, 13, 14]) {
      let lost = 0
      film(new Race(seed, deliveryThrough(AREAS[AREAS.length - 1])), aspect, ({ player, takedown }, chase, camera, solids) => {
        if (takedown || player.state === 'down') {
          lost = 0
          return
        }
        const eye = eyeOf(chase, camera)
        expect(solids.find((solid) => isInside(eye, solid))).toBeUndefined()
        lost = isHidden(eye, player, solids) ? lost + FRAME : 0
        expect(lost).toBeLessThan(0.5)
      })
    }
  })

  it('hops over a truck when the rider crosses over right in front of it', () => {
    const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 5000)
    const chase = new ChaseCamera(camera)
    const speed = 50
    const spot = { s: 900, x: 6, h: 0 }
    const truck = { ...BODIES.rig, s: spot.s - BODIES.rig.halfLength - 1.2, x: 0 }
    let lost = 0
    for (let time = 0; time < 4; time += FRAME) {
      for (const thing of [spot, truck]) thing.s += speed * FRAME
      if (time > 1) spot.x = Math.max(-6, spot.x - 14 * FRAME)
      chase.update({ ...alone(spot, speed), solids: [truck] }, FRAME)
      const eye = eyeOf(chase, camera)
      expect(isInside(eye, truck)).toBe(false)
      lost = isHidden(eye, spot, [truck]) ? lost + FRAME : 0
      expect(lost).toBeLessThan(0.5)
    }
    expect(eyeOf(chase, camera).x).toBeLessThan(-truck.halfWidth)
  })

  it('keeps up with a rider who is thrown across the whole road', () => {
    const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 5000)
    const chase = new ChaseCamera(camera)
    const spot = { s: 900, x: 7, h: 0 }
    let thrown = 0
    for (let time = 0; time < 3; time += FRAME) {
      spot.s += 50 * FRAME
      // As fast as a car's swing throws somebody, and slower and slower after that.
      if (time > 1) thrown = -36 * Math.exp((1 - time) * 3)
      spot.x = Math.max(-7, spot.x + thrown * FRAME)
      const scene = alone(spot, 50)
      chase.update({ ...scene, subject: { ...scene.subject, drift: thrown } }, FRAME)
      expect(Math.abs(onScreen(camera, spot).x)).toBeLessThan(1)
    }
  })

  it('a takedown shows the crash, and ends with the player back in the picture', () => {
    let filmed = 0
    for (const seed of [1, 5, 8, 9]) {
      let ending = false
      film(new Race(seed), aspect, ({ player, takedown }, _, camera) => {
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
