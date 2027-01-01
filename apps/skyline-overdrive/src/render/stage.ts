import * as THREE from 'three'
import type { Art } from './art'
import { air, FURTHEST } from './atmosphere'
import { createFilm, develop, hide, type Photo } from './photo'
import { Post } from './post'
import type { Quality } from './quality'
import { World } from './world'

/** Pixels along each side of the picture that is only drawn to warm up. */
const REHEARSAL = 64

/** The renderer, the camera and the world, ready to draw one frame at a time. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(65, 1, 0.12, FURTHEST)
  readonly post: Post
  readonly world: World
  private readonly quality: Quality
  private readonly lightAt = new THREE.Vector3()
  private readonly size = new THREE.Vector2(1, 1)
  private readonly aside = new THREE.Vector2()

  constructor(canvas: HTMLCanvasElement, quality: Quality, art: Art) {
    this.quality = quality
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false })
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // Counted per frame rather than per pass, so the numbers mean something.
    this.renderer.info.autoReset = false
    this.world = new World(this.renderer, quality, art)
    this.post = new Post(quality)
  }

  resize(width: number, height: number, scale = 1): void {
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio) * scale
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    this.fitPost()
    this.camera.aspect = width / height
    this.size.set(width, height)
    this.frame()
  }

  private fitPost(): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.post.resize(size.x, size.y)
  }

  /** Slides the picture right and up by a share of the screen, to leave room for a menu. */
  setAside(right: number, up: number): void {
    this.aside.set(right, up)
    this.frame()
  }

  /** Slides the picture so that a point in the world ends up at this place on screen, from 0 at the left and at the top to 1. `share` of the way there. */
  pin(point: THREE.Vector3, x: number, y: number, share: number): void {
    const { camera } = this
    camera.clearViewOffset()
    const at = this.lightAt.copy(point).project(camera)
    this.setAside((x - 0.5 - at.x * 0.5) * share, (0.5 - at.y * 0.5 - y) * share)
  }

  private frame(): void {
    const { camera, size, aside } = this
    if (aside.x === 0 && aside.y === 0) camera.clearViewOffset()
    else camera.setViewOffset(size.x, size.y, -aside.x * size.x, aside.y * size.y, size.x, size.y)
    camera.updateProjectionMatrix()
  }

  render(): void {
    this.renderer.info.reset()
    // What is lost in the haze does not have to be drawn.
    if (this.camera.far !== air.uSight.value) {
      this.camera.far = air.uSight.value
      this.camera.updateProjectionMatrix()
    }
    this.shoot(this.camera, null)
  }

  /**
   * Builds and draws everything once, hidden or out of sight. Graphics cards need a moment to get ready for
   * anything new, so without this the first boost, knockout and storm would each stutter.
   */
  async rehearse(): Promise<void> {
    const { renderer, post, world: { scene }, camera } = this
    // All together first, because many graphics cards can build several at the same time.
    post.compile(renderer)
    renderer.setRenderTarget(post.scene)
    await renderer.compileAsync(scene, camera)
    const before: Array<[THREE.Object3D, Pick<THREE.Object3D, 'visible' | 'frustumCulled'>]> = []
    scene.traverse((thing) => {
      const { visible, frustumCulled } = thing
      before.push([thing, { visible, frustumCulled }])
      Object.assign(thing, { visible: true, frustumCulled: false })
    })
    // As small as a stamp. The programs do not mind, and drawing everything at once in full size takes far longer.
    post.resize(REHEARSAL, REHEARSAL)
    this.render()
    this.fitPost()
    for (const [thing, was] of before) Object.assign(thing, was)
  }

  /** Takes a still without touching what is on screen. The world has to be posed for it already. */
  photograph(camera: THREE.PerspectiveCamera, rider: THREE.Object3D): Photo {
    const { renderer, post } = this
    const { scene } = this.world
    const film = createFilm()
    post.resize(film.width, film.height)
    this.shoot(camera, film)
    const bringBack = hide(scene.children.filter((child) => child !== rider && !(child instanceof THREE.Light)))
    renderer.shadowMap.autoUpdate = false
    post.cutOut(renderer, scene, camera, film)
    renderer.shadowMap.autoUpdate = true
    bringBack()
    const photo = develop(renderer, film)
    film.dispose()
    renderer.setRenderTarget(null)
    this.fitPost()
    return photo
  }

  private shoot(camera: THREE.PerspectiveCamera, film: THREE.WebGLRenderTarget | null): void {
    const { renderer, post, world } = this
    this.aimLightShafts(camera)
    post.lens.exposure = world.light.exposure
    const floor = world.mirror
    if (floor) {
      const { width, height } = post.scene
      floor.mirror.film(renderer, world.scene, camera, width, height, floor.power)
    }
    // The shadows are the same from above and from below, so they are only drawn once.
    renderer.shadowMap.autoUpdate = !floor
    post.render(renderer, world.scene, camera, air.uTime.value, film)
    renderer.shadowMap.autoUpdate = true
  }

  /** Works out where the sun or moon sits on screen, and fades its shafts near the edges. */
  private aimLightShafts(camera: THREE.PerspectiveCamera): void {
    const { lightAt } = this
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
