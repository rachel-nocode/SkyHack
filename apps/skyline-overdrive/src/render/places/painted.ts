import * as THREE from 'three'

/** A picture that gets painted the first time a place needs it, so nobody waits for what they may never see. */
export class Painted {
  readonly texture: THREE.CanvasTexture
  private readonly canvas = document.createElement('canvas')
  private paint: (() => void) | null

  constructor(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.paint = () => {
      this.canvas.width = width
      this.canvas.height = height
      draw(this.canvas.getContext('2d')!)
      this.texture.needsUpdate = true
    }
  }

  open(): void {
    this.paint?.()
    this.paint = null
  }

  dispose(): void {
    this.texture.dispose()
  }
}
