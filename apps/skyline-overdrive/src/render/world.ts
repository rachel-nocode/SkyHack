import * as THREE from 'three'
import { clamp01, smoothstep } from '../sim/math'
import { TUNNEL } from '../sim/track'
import { air, CLOUD_TOP, keyDirection, LAMP_TONES, MOODS, moodAt, setMood, type LightState, type MoodId } from './atmosphere'
import { bakeTextures, type BakedTextures } from './bake'
import { createAirships, type Airships } from './airships'
import { createAtrium, RING_GAP, RING_HEIGHT, type Atrium } from './atrium'
import { createCity, facadeMaterial, type City } from './city'
import { CloudSea } from './cloud-sea'
import { createStructureMaterial, type PaintMaterial } from './materials'
import type { Quality } from './quality'
import { roadPoint } from './ribbon'
import { createRoad, FIRST_LAMP, LAMP_GAP, NIGHT_BRIDGE, STRUCTURE_COLORS, type Road } from './road'
import { createRoadside, lampStands, type Roadside } from './roadside'
import { SignFaces, signMaterial } from './signs'
import type { SkySheets } from './skies'
import { Sky } from './sky'

/** Metres around the action that get shadows. */
const SHADOW_REACH = 30
const UP = new THREE.Vector3(0, 1, 0)
const ACROSS = new THREE.Vector3()
const ABOVE = new THREE.Vector3()

/** 1 inside a stretch of road, 0 outside it, with `fade` metres of change on both sides of each end. */
const within = ({ from, to }: { from: number; to: number }, s: number, fade: number) =>
  smoothstep(from - fade, from + fade + 0.01, s) * smoothstep(to + fade, to - fade - 0.01, s)

/** Everything that is part of the place rather than part of the race. */
export class World {
  readonly scene = new THREE.Scene()
  light: LightState = { keyPower: 0, ambient: 0, exposure: 1 }

  private readonly textures: BakedTextures
  private readonly sky: Sky
  private readonly clouds: CloudSea
  private readonly road: Road
  private readonly city: City
  private readonly roadside: Roadside
  private readonly signs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly structure: PaintMaterial
  private readonly facade = facadeMaterial()
  private readonly atrium: Atrium
  readonly airships: Airships
  private readonly key = new THREE.DirectionalLight('#ffffff', 1)
  private mood: MoodId | null = null
  private readonly scratch = new THREE.Vector3()
  /** Metres covered by one dot of the shadow map. */
  private shadowDot = 1

  constructor(renderer: THREE.WebGLRenderer, quality: Quality, skies: SkySheets) {
    this.textures = bakeTextures(renderer, quality.textureSize)
    air.uNoise.value = this.textures.noise
    this.sky = new Sky(renderer, skies)
    this.clouds = new CloudSea(CLOUD_TOP, quality.cloudDetail)
    this.structure = createStructureMaterial(STRUCTURE_COLORS, this.textures.concrete)
    this.road = createRoad(this.textures, this.structure)
    this.city = createCity(this.structure, this.facade, quality.cityDensity)
    const faces = new SignFaces()
    this.roadside = createRoadside(this.structure, faces, quality.cableStep)
    this.atrium = createAtrium(this.textures, this.facade, faces)
    this.signs = new THREE.Mesh(faces.build(), signMaterial(renderer.capabilities.getMaxAnisotropy()))
    this.signs.receiveShadow = true
    this.airships = createAirships(this.structure, this.signs.material)
    this.scene.add(
      this.sky.mesh, this.clouds.mesh, this.road.group, this.city.group, this.roadside.group, this.signs,
      this.atrium.group, this.airships.group,
      this.key, this.key.target,
    )
    this.setUpShadows(quality.shadowSize)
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
  update(focus: THREE.Vector3, camera: THREE.Vector3, s: number, dt: number): void {
    air.uTime.value += dt
    const blend = moodAt(s)
    const { from, to, t } = blend
    this.light = setMood(MOODS[from], MOODS[to], t)
    this.sky.show(blend)
    this.useReflections(t < 0.5 ? from : to, t)
    this.placeKeyLight(focus, t < 0.5 ? from : to)
    this.clouds.follow(camera)
    this.roadside.update(s)
    this.airships.update()
    this.placeLamps(s)
    // Street lights and signs come up as the daylight goes.
    this.structure.paint.uShine.value = 0.45 + Math.max(air.uNight.value, air.uStorm.value) * 0.75
  }

  /** Hands the four lamps around the player to every material, fading each in and out with distance. */
  private placeLamps(s: number): void {
    const { uLamps, uLampTone, uRoof, uNight, uStorm } = air
    const roof = within(TUNNEL, s, 6)
    const bridge = within(NIGHT_BRIDGE, s, 20)
    const dark = Math.max(uNight.value, uStorm.value)
    uRoof.value = roof
    uLampTone.value.copy(LAMP_TONES.street).lerp(LAMP_TONES.cables, bridge).lerp(LAMP_TONES.hall, roof)
    const place = (lamp: THREE.Vector4, at: number, x: number, h: number, gap: number, power: number) => {
      const point = roadPoint(at, x, h, this.scratch)
      lamp.set(point.x, point.y, point.z, power * clamp01(4 - (Math.abs(at - s) / gap) * 4))
    }
    if (roof > 0) {
      const first = Math.floor((s - TUNNEL.from) / RING_GAP) - 1
      uLamps.value.forEach((lamp, i) => place(lamp, TUNNEL.from + (first + i) * RING_GAP, 0, RING_HEIGHT, RING_GAP * 2, 420 * roof))
      return
    }
    const first = Math.floor((s - FIRST_LAMP) / LAMP_GAP)
    uLamps.value.forEach((lamp, i) => {
      const at = FIRST_LAMP + (first + Math.floor(i / 2)) * LAMP_GAP
      const lit = lampStands(at) || within(NIGHT_BRIDGE, at, 0) > 0
      place(lamp, at, i % 2 ? 5.6 : -5.6, 9.3, LAMP_GAP, lit ? 300 * dark : 0)
    })
  }

  /** The reflected sky changes in one step, hidden by a dip in brightness inside the storm wall. */
  private useReflections(mood: MoodId, t: number): void {
    if (mood !== this.mood) {
      this.mood = mood
      this.scene.environment = this.sky.reflections[mood]
    }
    const dip = 1 - Math.max(0, 1 - Math.abs(t - 0.5) * 6) * 0.45
    this.scene.environmentIntensity = this.light.ambient * dip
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
    this.sky.dispose()
    this.clouds.dispose()
    this.road.dispose()
    this.city.dispose()
    this.roadside.dispose()
    this.atrium.dispose()
    this.airships.dispose()
    this.facade.dispose()
    this.signs.geometry.dispose()
    this.signs.material.map?.dispose()
    this.signs.material.dispose()
    this.structure.dispose()
    this.textures.dispose()
  }
}
