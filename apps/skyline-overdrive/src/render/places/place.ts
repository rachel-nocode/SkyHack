import type * as THREE from 'three'
import type { Track } from '../../sim/track'
import type { Art } from '../art'
import { air } from '../atmosphere'
import type { Quality } from '../quality'
import { launchAirships } from './airships'
import { buildCity } from './city'
import { buildRoad } from './road'
import { ground, MOST_BRIDGES } from './road-surfaces'
import { buildRoadside } from './roadside'
import type { Scenery, Tone } from './scenery'
import { Site } from './site'
import type { Surfaces } from './surfaces'

/** Far off every road. */
const NOWHERE = { from: 1e6, to: 1e6 + 100 }

/** Tells the road surface where its lamps are, and which colours they have. */
function lightRoad({ course }: Track, { lights: { street, bridge, strips }, hall: lamps }: Scenery): void {
  const [hall = NOWHERE] = course.halls
  ground.uHall.value.set(hall.from, hall.to)
  if (lamps) air.uRoofGlow.value.set(...lamps.glow, lamps.lift)
  ground.uBridges.value.forEach((span, i) => {
    const { from, to } = course.bridges[i] ?? NOWHERE
    span.set(from, to)
  })
  const paint = (target: { value: THREE.Color }, tone: Tone) => target.value.fromArray([...tone])
  paint(ground.uStreet, street)
  paint(ground.uBridge, bridge)
  paint(ground.uStripDay, strips.day)
  paint(ground.uStripStorm, strips.storm)
  paint(ground.uStripDark, strips.dark)
  paint(ground.uStripLate, strips.late)
  ground.uStripTurn.value.set(...strips.turn)
}

/** One road with everything around it, from its first lamp to its last tower. */
export class Place {
  readonly site: Site
  readonly scenery: Scenery

  constructor(track: Track, scenery: Scenery, surfaces: Surfaces, quality: Quality, art: Art) {
    if (track.course.bridges.length > MOST_BRIDGES) throw new Error('The road surface can only light so many bridges.')
    this.scenery = scenery
    this.site = new Site(track, surfaces, quality, art)
    const { site } = this
    surfaces.atlas.clear()
    surfaces.glow.clear(track)
    lightRoad(track, scenery)
    buildRoad(site)
    buildCity(site, scenery.city)
    buildRoadside(site, scenery.lights.street)
    track.course.bridges.forEach((bridge, i) => scenery.bridges[i % scenery.bridges.length](site, bridge))
    scenery.furnish(site)
    launchAirships(site, scenery.airships)
    site.finish()
  }

  update(s: number): void {
    this.site.flying.visible = true
    this.site.update(s)
  }

  dispose(): void {
    this.site.dispose()
  }
}
