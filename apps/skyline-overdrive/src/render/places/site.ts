import * as THREE from 'three'
import type { Span, Track } from '../../sim/track'
import type { Art } from '../art'
import type { Mirror } from '../mirror'
import { Modeler } from '../modeling'
import type { Quality } from '../quality'
import { RoadCopies, type Placement } from '../ribbon'
import { Birds } from './birds'
import { Plumes } from './fumes'
import { Halos } from './halos'
import { Molten } from './molten'
import { NeonTubes } from './neon-tubes'
import type { RoadsideGlow } from './roadside-glow'
import { SignFaces } from './signs'
import { SparkShowers } from './spark-showers'
import type { Surfaces } from './surfaces'

export interface Shadows {
  cast?: boolean
  receive?: boolean
}

export interface Disposable {
  dispose(): void
}

const reaches = ({ from, to }: Span, s: number, margin: number) => s > from - margin && s < to + margin

/** Where a place is put together. It hands out the materials, and remembers everything that has to be cleared away again. */
export class Site {
  readonly group = new THREE.Group()
  /** Things that drift about in the sky, and could end up behind the rider's head in a photo. */
  readonly flying = new THREE.Group()
  readonly track: Track
  readonly surfaces: Surfaces
  readonly quality: Quality
  readonly art: Art
  /** The one floor that mirrors everything, if there is one. */
  mirror: Mirror | null = null
  readonly signs: SignFaces
  readonly smoke = new Plumes()
  readonly fire = new Plumes()
  readonly halos = new Halos()
  readonly molten = new Molten()
  readonly sparks = new SparkShowers()
  readonly tubes = new NeonTubes()
  readonly birds = new Birds()
  /** What the road mirrors. */
  readonly glow: RoadsideGlow
  private readonly kept = new Set<Disposable>()
  private readonly updates: Array<(s: number) => void> = []

  constructor(track: Track, surfaces: Surfaces, quality: Quality, art: Art) {
    this.track = track
    this.surfaces = surfaces
    this.quality = quality
    this.art = art
    this.signs = new SignFaces(surfaces.atlas)
    this.glow = surfaces.glow
    this.group.add(this.flying)
  }

  onBridge(s: number, margin = 0): boolean {
    return this.track.course.bridges.some((bridge) => reaches(bridge, s, margin))
  }

  nearGap(s: number, margin: number): boolean {
    return this.track.course.gaps.some((gap) => reaches(gap, s, margin))
  }

  indoors(s: number, margin = 0): boolean {
    return this.track.course.halls.some((hall) => reaches(hall, s, margin))
  }

  /** Clears something away together with the place, and gives it back. */
  keep<T extends Disposable>(thing: T): T {
    this.kept.add(thing)
    return thing
  }

  add(geometry: THREE.BufferGeometry, material: THREE.Material, { cast = false, receive = false }: Shadows = {}): THREE.Mesh {
    const mesh = new THREE.Mesh(this.keep(geometry), material)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    this.group.add(mesh)
    return mesh
  }

  /** One solid model. Only big things throw shadows, because a real sun blurs the shadow of a pole away to nothing. */
  piece(draw: (m: Modeler) => void, { cast = false, receive = true }: Shadows = {}, material: THREE.Material = this.surfaces.structure): void {
    const m = new Modeler()
    draw(m)
    this.add(m.build(), material, { cast, receive })
  }

  /** Puts up what was collected along the way: signs, birds, smoke, fire, glow, molten metal, sparks and neon. Comes last. */
  finish(): void {
    const { signs, birds, smoke, fire, halos, molten, sparks, tubes, glow, surfaces } = this
    glow.finish()
    this.add(signs.build(), surfaces.sign, { receive: true })
    if (molten.count > 0) this.add(molten.build(), surfaces.molten)
    if (birds.count > 0) this.add(birds.build(), surfaces.bird).frustumCulled = false
    // The furthest back comes first, so whatever is nearer goes over it.
    const floating = [[tubes, surfaces.tube], [smoke, surfaces.smoke], [halos, surfaces.halo], [fire, surfaces.fire], [sparks, surfaces.spark]] as const
    floating.forEach(([cards, material], i) => {
      if (cards.count === 0) return
      const mesh = this.add(cards.build(), material)
      mesh.frustumCulled = false
      mesh.renderOrder = 8 + i
    })
  }

  /** Many copies of one model along the road. */
  copies(geometry: THREE.BufferGeometry, material: THREE.Material, placements: Placement[], ahead?: number, behind?: number): RoadCopies {
    const copies = new RoadCopies(this.keep(geometry), material, placements, ahead, behind)
    this.group.add(copies.mesh)
    this.everyFrame((s) => copies.update(s))
    return copies
  }

  /** `update` hears how far along the road the action is. */
  everyFrame(update: (s: number) => void): void {
    this.updates.push(update)
  }

  update(s: number): void {
    for (const update of this.updates) update(s)
  }

  dispose(): void {
    for (const thing of this.kept) thing.dispose()
    this.group.traverse((thing) => {
      if (thing instanceof THREE.InstancedMesh) thing.dispose()
    })
  }
}
