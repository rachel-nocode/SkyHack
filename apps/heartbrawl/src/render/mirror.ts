import * as THREE from 'three'
import { air } from './atmosphere'
import { reflected } from './hall-material'

/** From the picture's own numbers, which run from -1 to 1, to those of a texture. */
const TO_TEXTURE = new THREE.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)
const AHEAD = new THREE.Vector3()
const PLANE = new THREE.Plane()
const CUT = new THREE.Vector4()
const CORNER = new THREE.Vector4()

/** A polished floor. Before every picture the world is drawn once more, the way the floor sees it: from below and upside down. */
export class Mirror {
  private readonly floor: THREE.Mesh
  private readonly height: number
  /** How big its picture is, next to the one on screen. */
  private readonly share: number
  private readonly eye = new THREE.PerspectiveCamera()
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })

  /** `floor` lies flat at this height in the world. */
  constructor(floor: THREE.Mesh, height: number, share: number) {
    this.floor = floor
    this.height = height
    this.share = share
  }

  /** `power` fades the picture in, from 0 to 1. The one on screen is going to be `width` by `height` dots. */
  film(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number, power: number): void {
    const { target, eye, floor } = this
    target.setSize(Math.round(width * this.share), Math.round(height * this.share))
    this.lookUp(camera)
    air.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * target.height)
    // Nothing may be drawn with the very picture that is being made.
    floor.visible = false
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, eye)
    floor.visible = true
    reflected.uMirror.value = target.texture
    reflected.uMirrorOn.value = power
  }

  /** Puts a second camera under the floor, as deep as the real one is high, and cuts away everything below the floor. */
  private lookUp(camera: THREE.PerspectiveCamera): void {
    const { eye, height } = this
    const { projectionMatrix: lens } = eye
    const mirrored = (way: THREE.Vector3) => way.setY(-way.y)
    eye.position.setFromMatrixPosition(camera.matrixWorld)
    eye.position.y = height * 2 - eye.position.y
    mirrored(eye.up.setFromMatrixColumn(camera.matrixWorld, 1))
    eye.lookAt(mirrored(AHEAD.setFromMatrixColumn(camera.matrixWorld, 2).negate()).add(eye.position))
    eye.updateMatrixWorld()
    lens.copy(camera.projectionMatrix)
    // What was off to the right for the real camera is off to the left for this one.
    lens.elements[8] *= -1
    reflected.uMirrorView.value.multiplyMatrices(TO_TEXTURE, lens).multiply(eye.matrixWorldInverse)

    // Tilts the near end of what the camera sees until it lies in the floor. After Eric Lengyel, "Oblique View Frustum Depth Projection and Clipping".
    PLANE.setComponents(0, 1, 0, -height).applyMatrix4(eye.matrixWorldInverse)
    CUT.set(PLANE.normal.x, PLANE.normal.y, PLANE.normal.z, PLANE.constant)
    CORNER.set((Math.sign(CUT.x) + lens.elements[8]) / lens.elements[0], (Math.sign(CUT.y) + lens.elements[9]) / lens.elements[5], -1, (1 + lens.elements[10]) / lens.elements[14])
    CUT.multiplyScalar(2 / CUT.dot(CORNER))
    lens.elements[2] = CUT.x
    lens.elements[6] = CUT.y
    lens.elements[10] = CUT.z + 1
    lens.elements[14] = CUT.w
    eye.projectionMatrixInverse.copy(lens).invert()
  }

  dispose(): void {
    this.target.dispose()
    reflected.uMirror.value = null
    reflected.uMirrorOn.value = 0
  }
}
