import * as THREE from 'three'
import { air } from './atmosphere'
import { Post } from './post'
import type { Quality } from './quality'
import { World } from './world'

/** The renderer, the camera and the world, ready to draw one frame at a time. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(65, 1, 0.12, 4200)
  readonly post: Post
  readonly world: World
  private readonly quality: Quality
  private readonly lightAt = new THREE.Vector3()
  private readonly size = new THREE.Vector2(1, 1)
  private readonly aside = new THREE.Vector2()

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false })
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // Counted per frame rather than per pass, so the numbers mean something.
    this.renderer.info.autoReset = false
    this.world = new World(this.renderer, quality)
    this.post = new Post(quality)
  }

  resize(width: number, height: number, scale = 1): void {
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio) * scale
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.post.resize(size.x, size.y)
    this.camera.aspect = width / height
    this.size.set(width, height)
    this.frame()
  }

  /** Slides the picture right and up by a share of the screen, to leave room for a menu. */
  setAside(right: number, up: number): void {
    this.aside.set(right, up)
    this.frame()
  }

  private frame(): void {
    const { camera, size, aside } = this
    if (aside.x === 0 && aside.y === 0) camera.clearViewOffset()
    else camera.setViewOffset(size.x, size.y, -aside.x * size.x, aside.y * size.y, size.x, size.y)
    camera.updateProjectionMatrix()
  }

  render(): void {
    this.renderer.info.reset()
    this.aimLightShafts()
    this.post.lens.exposure = this.world.light.exposure
    this.post.render(this.renderer, this.world.scene, this.camera, air.uTime.value)
  }

  /** Works out where the sun or moon sits on screen, and fades its shafts near the edges. */
  private aimLightShafts(): void {
    const { camera, lightAt } = this
    camera.updateMatrixWorld()
    lightAt.copy(air.uKeyDir.value).multiplyScalar(1000).add(camera.position)
    const ahead = lightAt.clone().applyMatrix4(camera.matrixWorldInverse).z < 0
    lightAt.project(camera)
    const off = Math.max(Math.abs(lightAt.x), Math.abs(lightAt.y))
    const visible = ahead ? Math.max(0, Math.min(1, 1.6 - off)) : 0
    const power = (1 - air.uStorm.value) * (air.uNight.value > 0.5 ? 0.25 : 0.55)
    this.post.lens.light.set(lightAt.x * 0.5 + 0.5, lightAt.y * 0.5 + 0.5, visible * power)
  }

  dispose(): void {
    this.world.dispose()
    this.post.dispose()
    this.renderer.dispose()
  }
}
