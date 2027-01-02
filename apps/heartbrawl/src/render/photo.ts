import * as THREE from 'three'

/** The shape phones and feeds like best: a little taller than it is wide. */
export const PHOTO = { width: 1080, height: 1350 } as const

/** A still from the game, ready to draw on: the whole picture, and the rider alone with nothing behind them. */
export interface Photo {
  whole: HTMLCanvasElement
  rider: HTMLCanvasElement
}

/** Somewhere to draw a photo, in the same colours as the screen. */
export function createFilm(): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(PHOTO.width, PHOTO.height, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false })
}

/** Hides things for a photo. Returns a way to bring back the ones that were showing. */
export function hide(things: readonly THREE.Object3D[]): () => void {
  const showing = things.filter((thing) => thing.visible)
  for (const thing of showing) thing.visible = false
  return () => {
    for (const thing of showing) thing.visible = true
  }
}

/** Reads a finished photo back from the graphics card. Its alpha says how much of each pixel the rider covers. */
export function develop(renderer: THREE.WebGLRenderer, film: THREE.WebGLRenderTarget): Photo {
  const { width, height } = film
  const pixels = new Uint8ClampedArray(width * height * 4)
  renderer.readRenderTargetPixels(film, 0, 0, width, height, pixels)
  const rider = new ImageData(width, height)
  const row = width * 4
  // Graphics cards count rows from the bottom, pictures from the top.
  for (let y = 0; y < height; y += 1) rider.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row)
  const whole = new ImageData(new Uint8ClampedArray(rider.data), width, height)
  for (let i = 3; i < whole.data.length; i += 4) whole.data[i] = 255
  return { whole: print(whole), rider: print(rider) }
}

function print(picture: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  canvas.getContext('2d')!.putImageData(picture, 0, 0)
  return canvas
}
