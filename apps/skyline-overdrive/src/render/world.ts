import * as THREE from 'three'
import { clamp01, lerp, smoothstep } from '../sim/math'
import { presence, type Track } from '../sim/track'
import type { Art } from './art'
import { air, CLOUD_TOP, darkness, keyDirection, MOODS, moodAt, setMood, type LightState, type MoodId } from './atmosphere'
import { bakeTextures, type BakedTextures } from './bake'
import { CloudSea } from './cloud-sea'
import { sceneryFor } from './places'
import { Place } from './places/place'
import { FIRST_LAMP, LAMP_GAP } from './places/road-surfaces'
import { lampStands } from './places/roadside'
import type { Disposable } from './places/site'
import { createSurfaces, type Surfaces } from './places/surfaces'
import type { Mirror } from './mirror'
import type { Quality } from './quality'
import { CLEAR, type Mist } from './mist'
import { layRoad, roadPoint } from './ribbon'
import { Sky } from './sky'

/** Metres around the action that get shadows. */
const SHADOW_REACH = 30
/** How thick the haze is in the middle of a cloud. The bike can still be seen, and hardly anything else. */
const CLOUD_FOG = 0.12
const UP = new THREE.Vector3(0, 1, 0)
const ACROSS = new THREE.Vector3()
const ABOVE = new THREE.Vector3()
const TONE = new THREE.Color()

/** Everything that is part of the place rather than part of the race. */
export class World {
  readonly scene = new THREE.Scene()
  light: LightState = { keyPower: 0, ambient: 0, exposure: 1 }

  private readonly quality: Quality
  private readonly art: Art
  private readonly textures: BakedTextures
  private readonly surfaces: Surfaces
  private readonly sky: Sky
  private readonly clouds: CloudSea
  private place: Place | null = null
  /** What shiny things mirror inside a hall that brings its own light. */
  private interior: THREE.Texture | null = null
  private readonly key = new THREE.DirectionalLight('#ffffff', 1)
  private readonly scratch = new THREE.Vector3()
  /** How far along the road the action is. */
  private at = 0
  /** Metres covered by one dot of the shadow map. */
  private shadowDot = 1

  constructor(renderer: THREE.WebGLRenderer, quality: Quality, art: Art) {
    this.quality = quality
    this.art = art
    this.textures = bakeTextures(renderer, quality.textureSize)
    air.uNoise.value = this.textures.noise
    this.surfaces = createSurfaces(this.textures, renderer.capabilities.getMaxAnisotropy())
    this.sky = new Sky(renderer, art.skies)
    this.clouds = new CloudSea(CLOUD_TOP, quality.cloudDetail)
    this.scene.add(this.sky.mesh, this.clouds.mesh, this.key, this.key.target)
    this.setUpShadows(quality.shadowSize)
  }

  /** True if this road is already here. */
  holds(track: Track): boolean {
    return this.place?.site.track === track
  }

  /** Clears the old place away and builds the one around another road. It takes a moment, so do it out of sight. */
  enter(track: Track): void {
    if (this.holds(track)) return
    this.leave()
    // Lights, flames and water follow this clock. After days without a break its numbers are too big for a graphics card, and everything moves in jerks.
    air.uTime.value = 0
    layRoad(track)
    const scenery = sceneryFor(track.course)
    this.place = new Place(track, scenery, this.surfaces, this.quality, this.art)
    this.scene.add(this.place.site.group)
    for (const { mood } of scenery.moods) this.sky.reflection(mood)
    if (scenery.interior) this.filmInterior(this.place)
  }

  /** Seen from further in than half way, because that is where riders come to a stop. */
  private filmInterior({ site }: Place): void {
    const { from, to } = site.track.course.halls[0]
    const s = lerp(from, to, 0.6)
    const spot = roadPoint(s, 0, 1.2)
    this.update(spot, spot, s, 0)
    this.interior = site.keep(this.sky.film(this.scene, spot)).texture
  }

  private leave(): void {
    if (!this.place) return
    this.scene.remove(this.place.site.group)
    this.place.dispose()
    this.place = null
    this.interior = null
  }

  /** Clears the sky of anything that could end up behind the rider in a photo. It comes back with the next frame. */
  clearSky(): void {
    if (this.place) this.place.site.flying.visible = false
  }

  private setUpShadows(size: number): void {
    const { key } = this
    key.castShadow = true
    key.shadow.mapSize.set(size, size)
    key.shadow.bias = -0.0004
    // The sun is low, so flat surfaces need a push of a couple of shadow dots or they stripe themselves.
    this.shadowDot = (SHADOW_REACH * 2) / size
    key.shadow.normalBias = this.shadowDot * 2.4
    const { camera } = key.shadow
    camera.left = -SHADOW_REACH
    camera.right = SHADOW_REACH
    camera.top = SHADOW_REACH
    camera.bottom = -SHADOW_REACH
    camera.near = 1
    camera.far = 260
  }

  /** `focus` is where the action is, `s` is how far along the road that is. */
  update(focus: THREE.Vector3, camera: THREE.Vector3, s: number, dt: number, mist: Mist = CLEAR): void {
    const { place } = this
    if (!place) return
    this.at = s
    air.uTime.value += dt
    const { moods, next } = place.scenery
    const blend = moodAt(moods, s)
    const { from, to, t } = blend
    // The light of the next area meets the player at its gate. Its clouds stay behind the mist until they are here.
    this.light = next && mist.turn > 0 ? setMood(MOODS[to], MOODS[next], mist.turn) : setMood(MOODS[from], MOODS[to], t)
    air.uMist.value = mist.depth
    air.uFog.value = lerp(air.uFog.value, CLOUD_FOG, mist.depth)
    this.sky.show(blend)
    air.uInside.value = place.scenery.interior ? presence(place.site.track.course.halls, s, 5) : 0
    this.useReflections(t < 0.5 ? from : to, t)
    this.placeKeyLight(focus, t < 0.5 ? from : to)
    this.clouds.follow(camera)
    place.update(s)
    this.placeLamps(place, s)
    // Street lights and signs come up as the daylight goes.
    for (const { paint } of [this.surfaces.structure, this.surfaces.mill, this.surfaces.street]) paint.uShine.value = 0.45 + darkness() * 0.75
  }

  /** Hands the four lamps around the player to every material, fading each in and out with distance. */
  private placeLamps({ site, scenery: { lights, hall } }: Place, s: number): void {
    const { bridges, halls } = site.track.course
    const { uLamps, uLampTone, uRoof } = air
    const roof = hall ? presence(halls, s, 6) : 0
    const dark = darkness()
    uRoof.value = roof
    uLampTone.value.setRGB(...lights.street).lerp(TONE.setRGB(...lights.bridge), presence(bridges, s, 20))
    const place = (lamp: THREE.Vector4, at: number, x: number, h: number, gap: number, power: number) => {
      const point = roadPoint(at, x, h, this.scratch)
      lamp.set(point.x, point.y, point.z, power * clamp01(4 - (Math.abs(at - s) / gap) * 4))
    }
    if (hall && roof > 0) {
      uLampTone.value.lerp(TONE.setRGB(...hall.tone), roof)
      const { from } = halls[0]
      const first = Math.floor((s - from) / hall.gap) - 1
      uLamps.value.forEach((lamp, i) => {
        const at = first + i
        place(lamp, from + at * hall.gap, at % 2 ? hall.aside : -hall.aside, hall.height, hall.gap * 2, hall.power * roof)
      })
      return
    }
    const first = Math.floor((s - FIRST_LAMP) / LAMP_GAP)
    uLamps.value.forEach((lamp, i) => {
      const at = FIRST_LAMP + (first + Math.floor(i / 2)) * LAMP_GAP
      const lit = lampStands(site, at) || site.onBridge(at)
      place(lamp, at, i % 2 ? 5.6 : -5.6, 9.3, LAMP_GAP, lit ? 300 * dark : 0)
    })
  }

  /** The reflected sky changes in one step, hidden by a dip in brightness inside the storm wall, or by the doorway of a hall. */
  private useReflections(mood: MoodId, t: number): void {
    const { scene, interior } = this
    if (interior && air.uInside.value > 0.5) {
      scene.environment = interior
      scene.environmentIntensity = 1
      return
    }
    scene.environment = this.sky.reflection(mood)
    const dip = 1 - Math.max(0, 1 - Math.abs(t - 0.5) * 6) * 0.45
    scene.environmentIntensity = this.light.ambient * dip
  }

  /** The polished floor of a hall that is not far away, and how clearly to show what it mirrors. */
  get mirror(): { mirror: Mirror; power: number } | null {
    if (!this.place?.site.mirror) return null
    const { mirror, track } = this.place.site
    const power = smoothstep(-190, -130, this.at - track.course.halls[0].from)
    return power > 0 ? { mirror, power } : null
  }

  private placeKeyLight(focus: THREE.Vector3, mood: MoodId): void {
    const { key, shadowDot } = this
    const toKey = keyDirection(MOODS[mood], this.scratch)
    key.color.set(MOODS[mood].key)
    key.intensity = this.light.keyPower
    // Moves in whole dots, or every shadow edge would crawl as the race goes by.
    const across = ACROSS.crossVectors(UP, toKey).normalize()
    const above = ABOVE.crossVectors(toKey, across)
    const snap = (axis: THREE.Vector3) => Math.round(focus.dot(axis) / shadowDot) * shadowDot
    const target = key.target.position.copy(toKey).multiplyScalar(focus.dot(toKey))
    target.addScaledVector(across, snap(across)).addScaledVector(above, snap(above))
    key.position.copy(toKey).multiplyScalar(130).add(target)
  }

  dispose(): void {
    this.leave()
    const surfaces: Record<keyof Surfaces, Disposable> = this.surfaces
    for (const thing of [...Object.values(surfaces), this.sky, this.clouds, this.textures]) thing.dispose()
  }
}
