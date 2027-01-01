import * as THREE from 'three'
import type { Art } from './art'
import type { Look } from './cast'
import { createPaintMaterial, type PaintMaterial } from './materials'
import { suitColors } from './rider-model'
import { createAim, createJoints, createSkeleton, poseBones, type Aim, type Joints } from './skeleton'

/** Riders usually have the sun behind them, so they and their bikes carry a little light of their own. */
export const FILL = 0.3

/** Somebody in leathers: a sculpted body that goes wherever its joints go. */
export class Figure {
  /** World positions of the joints this frame. */
  readonly joints: Joints = createJoints()
  readonly aim: Aim = createAim()
  readonly paint: PaintMaterial
  /** The body, and whatever is bolted to the helmet. */
  readonly meshes: readonly THREE.SkinnedMesh[]
  private readonly levels: ReadonlyArray<readonly THREE.BufferGeometry[]>
  private readonly skeleton: THREE.Skeleton
  private readonly bones: readonly THREE.Matrix4[]

  /** `level` is how simple the model is: 0 is for close-ups. */
  constructor({ livery, shape }: Look, { pieces, pose }: Art['rider'], suit: THREE.Texture, level: number) {
    this.paint = createPaintMaterial(suitColors(livery.paint, livery.accent, livery.suit), { grime: 0.6, motion: 0, decal: 'suit', fill: FILL, glossy: true, sculpted: true })
    this.paint.paint.uDecal.value = suit
    this.skeleton = createSkeleton(pose, shape.bulk)
    this.bones = this.skeleton.bones.map((bone) => bone.matrixWorld)
    this.levels = [pieces.body, pieces[`crest.${shape.crest}`]]
    this.meshes = this.levels.map((levels) => skinned(levels[level], this.paint, this.skeleton))
  }

  setLevel(level: number): void {
    this.meshes.forEach((mesh, i) => { mesh.geometry = this.levels[i][level] })
  }

  /** The next simpler version of each mesh. */
  get simple(): THREE.BufferGeometry[] {
    return this.levels.map((levels) => levels[1])
  }

  /** Moves the body to where the joints are now. */
  follow(): void {
    poseBones(this.joints, this.aim, this.bones)
  }

  dispose(): void {
    this.paint.dispose()
    this.skeleton.dispose()
  }
}

/** A mesh that bends with a skeleton. */
function skinned(geometry: THREE.BufferGeometry, material: THREE.Material, skeleton: THREE.Skeleton): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geometry, material)
  mesh.bind(skeleton, new THREE.Matrix4())
  mesh.castShadow = true
  mesh.receiveShadow = true
  // Bones move it far from where it was sculpted, so the renderer must not try to work out where it is.
  mesh.frustumCulled = false
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  return mesh
}
