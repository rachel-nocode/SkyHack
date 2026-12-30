import * as THREE from 'three'
import { STEADY_LIGHT } from './materials'
import type { Racer } from './racer'

const VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vFacing;
varying vec3 vToEye;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vFacing = transformedNormal;
  vToEye = -mvPosition.xyz;
}
`

/** Glass: clear when you look straight at it, and bright around the edges. */
const FRAGMENT = /* glsl */ `
uniform vec3 uTone;
varying vec3 vFacing;
varying vec3 vToEye;
void main() {
  float squareOn = clamp(dot(normalize(vFacing + vec3(1e-6)), normalize(vToEye)), 0.0, 1.0);
  float edge = 1.0 - squareOn;
  float power = 0.05 + edge * edge;
  gl_FragColor = vec4(uTone * power, clamp(max(uTone.r, max(uTone.g, uTone.b)) * power * 1.4, 0.0, 1.0));
}
`

interface Piece {
  mesh: THREE.Mesh
  copy: THREE.Mesh
  /** Where it was, seen from the road. */
  place: THREE.Matrix4
}

interface Joint {
  bone: THREE.Bone
  copy: THREE.Bone
  place: THREE.Matrix4
}

const FROM_ROAD = new THREE.Matrix4()

/** A rider and their bike in coloured glass, frozen in the pose they had the moment it was taken. */
export class Echo {
  readonly group = new THREE.Group()
  /** Seconds since it was taken. */
  age = Infinity
  private readonly material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uTone: { value: new THREE.Color() } }, ...STEADY_LIGHT })
  private readonly pieces: readonly Piece[]
  private readonly joints: readonly Joint[]
  private readonly skeleton: THREE.Skeleton

  constructor(racer: Racer) {
    const outline = racer.outline
    const body = outline.map(({ mesh }) => mesh).find((mesh) => mesh instanceof THREE.SkinnedMesh)!
    this.joints = body.skeleton.bones.map((bone) => ({ bone, copy: new THREE.Bone(), place: new THREE.Matrix4() }))
    this.skeleton = new THREE.Skeleton(this.joints.map(({ copy }) => copy), body.skeleton.boneInverses)
    this.pieces = outline.map(({ mesh, simple }) => ({ mesh, copy: this.shape(mesh, simple), place: new THREE.Matrix4() }))
    this.group.add(...this.pieces.map(({ copy }) => copy))
    this.group.visible = false
  }

  private shape(mesh: THREE.Mesh, simple: THREE.BufferGeometry): THREE.Mesh {
    const copy = mesh instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(simple, this.material) : new THREE.Mesh(simple, this.material)
    if (copy instanceof THREE.SkinnedMesh) copy.bind(this.skeleton, new THREE.Matrix4())
    copy.matrixAutoUpdate = false
    copy.frustumCulled = false
    copy.renderOrder = 17
    return copy
  }

  /** Remembers the pose the racer has right now. `road` is the road under them. */
  take(racer: Racer, road: THREE.Matrix4): void {
    this.age = 0
    racer.group.updateMatrixWorld(true)
    FROM_ROAD.copy(road).invert()
    for (const { mesh, copy, place } of this.pieces) {
      copy.visible = mesh.visible
      place.multiplyMatrices(FROM_ROAD, mesh.matrixWorld)
    }
    for (const { bone, place } of this.joints) place.multiplyMatrices(FROM_ROAD, bone.matrixWorld)
  }

  /** Puts it on this piece of road, as bright as `tone`. */
  show(road: THREE.Matrix4, tone: THREE.Color): void {
    this.group.visible = true
    this.material.uniforms.uTone.value.copy(tone)
    for (const { copy, place } of this.pieces) {
      // The bones take the rider where they have to be. Everything else is moved by itself.
      if (!(copy instanceof THREE.SkinnedMesh)) copy.matrix.multiplyMatrices(road, place)
      copy.matrixWorldNeedsUpdate = true
    }
    for (const { copy, place } of this.joints) copy.matrixWorld.multiplyMatrices(road, place)
  }

  dispose(): void {
    this.material.dispose()
    this.skeleton.dispose()
  }
}
