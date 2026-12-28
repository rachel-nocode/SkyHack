import * as THREE from 'three'
import { fbm2, ridged2, simplex2 } from './noise'

export interface TextureSet {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  aoMap: THREE.CanvasTexture
}

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('2D context unavailable for procedural textures')
  return { canvas, ctx }
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = false): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeatX, repeatY)
  texture.anisotropy = 8
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
  return texture
}

function heightToNormal(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength
      const dz = 1
      const len = Math.hypot(dx, dy, dz) || 1
      const i = (y * size + x) * 4
      image.data[i] = ((dx / len) * 0.5 + 0.5) * 255
      image.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255
      image.data[i + 2] = ((dz / len) * 0.5 + 0.5) * 255
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

function grayCanvas(values: Float32Array, size: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  for (let i = 0; i < values.length; i += 1) {
    const v = Math.max(0, Math.min(255, values[i] * 255))
    image.data[i * 4] = v
    image.data[i * 4 + 1] = v
    image.data[i * 4 + 2] = v
    image.data[i * 4 + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

export function createAsphaltTextures(size = 1024): TextureSet {
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const ao = new Float32Array(size * size)

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size
      const v = y / size
      const grain = fbm2(u * 18, v * 18, 5, 3)
      const cracks = ridged2(u * 7, v * 7, 4, 11)
      const rut = Math.exp(-((u - 0.32) ** 2) / 0.004) + Math.exp(-((u - 0.68) ** 2) / 0.004)
      const puddle = Math.max(0, fbm2(u * 3.2, v * 3.2, 4, 21) - 0.18)
      const h = 0.45 + grain * 0.18 - cracks * 0.22 - rut * 0.08
      height[y * size + x] = h
      const wet = Math.min(1, puddle * 1.8)
      rough[y * size + x] = THREE.MathUtils.clamp(0.78 - wet * 0.62 + grain * 0.08, 0.08, 0.95)
      ao[y * size + x] = THREE.MathUtils.clamp(0.72 + grain * 0.2 - cracks * 0.25 - rut * 0.1, 0.35, 1)
      const shade = 28 + grain * 22 - cracks * 18 - rut * 10
      const i = (y * size + x) * 4
      image.data[i] = shade + wet * 8
      image.data[i + 1] = shade + 2 + wet * 10
      image.data[i + 2] = shade + 6 + wet * 14
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return {
    map: toTexture(canvas, 2, 8, true),
    normalMap: toTexture(heightToNormal(height, size, 4.8), 2, 8),
    roughnessMap: toTexture(grayCanvas(rough, size), 2, 8),
    aoMap: toTexture(grayCanvas(ao, size), 2, 8),
  }
}

export function createCarbonTextures(size = 512): TextureSet {
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const ao = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const weave = ((Math.floor(x / 8) + Math.floor(y / 8)) & 1) === 0 ? 1 : 0.55
      const fiber = 0.5 + 0.5 * Math.sin((x + y) * 0.7)
      const n = fbm2(x / size * 10, y / size * 10, 3, 5)
      const h = weave * 0.55 + fiber * 0.2 + n * 0.1
      height[y * size + x] = h
      rough[y * size + x] = 0.28 + (1 - weave) * 0.18
      ao[y * size + x] = 0.55 + weave * 0.35
      const c = 18 + weave * 28 + n * 10
      const i = (y * size + x) * 4
      image.data[i] = c
      image.data[i + 1] = c + 2
      image.data[i + 2] = c + 6
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return {
    map: toTexture(canvas, 3, 3, true),
    normalMap: toTexture(heightToNormal(height, size, 3.4), 3, 3),
    roughnessMap: toTexture(grayCanvas(rough, size), 3, 3),
    aoMap: toTexture(grayCanvas(ao, size), 3, 3),
  }
}

export function createPaintTextures(hex: string, size = 512): TextureSet {
  const color = new THREE.Color(hex)
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const ao = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const flake = fbm2(x / size * 22, y / size * 22, 4, 9)
      const scratch = Math.max(0, ridged2(x / size * 6, y / size * 14, 3, 17) - 0.55)
      height[y * size + x] = 0.5 + flake * 0.08 - scratch * 0.2
      rough[y * size + x] = 0.18 + scratch * 0.35 + Math.abs(flake) * 0.05
      ao[y * size + x] = 0.82 - scratch * 0.2
      const i = (y * size + x) * 4
      image.data[i] = THREE.MathUtils.clamp((color.r + flake * 0.05) * 255, 0, 255)
      image.data[i + 1] = THREE.MathUtils.clamp((color.g + flake * 0.05) * 255, 0, 255)
      image.data[i + 2] = THREE.MathUtils.clamp((color.b + flake * 0.06) * 255, 0, 255)
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return {
    map: toTexture(canvas, 2, 2, true),
    normalMap: toTexture(heightToNormal(height, size, 2.2), 2, 2),
    roughnessMap: toTexture(grayCanvas(rough, size), 2, 2),
    aoMap: toTexture(grayCanvas(ao, size), 2, 2),
  }
}

export function createConcreteTextures(size = 512): TextureSet {
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const ao = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size
      const v = y / size
      const n = fbm2(u * 8, v * 8, 5, 13)
      const seam = Math.min(Math.abs((u * 4) % 1 - 0.5), Math.abs((v * 2) % 1 - 0.5))
      const seamMask = seam < 0.03 ? 1 : 0
      height[y * size + x] = 0.5 + n * 0.2 - seamMask * 0.25
      rough[y * size + x] = 0.82 + n * 0.1
      ao[y * size + x] = 0.7 + n * 0.2 - seamMask * 0.25
      const shade = 92 + n * 28 - seamMask * 30
      const i = (y * size + x) * 4
      image.data[i] = shade
      image.data[i + 1] = shade - 2
      image.data[i + 2] = shade - 6
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return {
    map: toTexture(canvas, 2, 4, true),
    normalMap: toTexture(heightToNormal(height, size, 3.6), 2, 4),
    roughnessMap: toTexture(grayCanvas(rough, size), 2, 4),
    aoMap: toTexture(grayCanvas(ao, size), 2, 4),
  }
}

export function createTerrainTextures(size = 512): TextureSet {
  const { canvas, ctx } = makeCanvas(size)
  const image = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const ao = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n = fbm2(x / size * 6, y / size * 6, 5, 29)
      const ridge = ridged2(x / size * 4, y / size * 4, 4, 31)
      height[y * size + x] = 0.4 + n * 0.3 + ridge * 0.2
      rough[y * size + x] = 0.9
      ao[y * size + x] = 0.6 + n * 0.25
      const i = (y * size + x) * 4
      image.data[i] = 28 + ridge * 30
      image.data[i + 1] = 36 + n * 24
      image.data[i + 2] = 32 + ridge * 10
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return {
    map: toTexture(canvas, 6, 6, true),
    normalMap: toTexture(heightToNormal(height, size, 5), 6, 6),
    roughnessMap: toTexture(grayCanvas(rough, size), 6, 6),
    aoMap: toTexture(grayCanvas(ao, size), 6, 6),
  }
}

export function createWindowTexture(size = 512): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size)
  ctx.fillStyle = '#1a2230'
  ctx.fillRect(0, 0, size, size)
  const cols = 4
  const rows = 7
  const cellW = size / cols
  const cellH = size / rows
  for (let row = 0; row < rows; row += 1) {
    ctx.fillStyle = '#121824'
    ctx.fillRect(0, row * cellH, size, 5)
    for (let col = 0; col < cols; col += 1) {
      const x = col * cellW
      const y = row * cellH
      const lit = simplex2(col * 0.7, row * 0.55, 4) > -0.35
      const warm = simplex2(col * 1.3, row * 0.9, 8) > 0.0
      ctx.fillStyle = '#0c1118'
      ctx.fillRect(x + 10, y + 12, cellW - 20, cellH - 22)
      if (lit) {
        ctx.fillStyle = warm ? '#ffe0b0' : '#b7e6ff'
        ctx.fillRect(x + 16, y + 18, cellW - 32, cellH - 34)
      } else {
        ctx.fillStyle = '#243044'
        ctx.fillRect(x + 16, y + 18, cellW - 32, cellH - 34)
      }
      ctx.fillStyle = '#3a465c'
      ctx.fillRect(x + cellW / 2 - 1.5, y + 18, 3, cellH - 34)
    }
  }
  const texture = toTexture(canvas, 1, 1, true)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  return texture
}

export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size)
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(0,0,0,0.72)')
  gradient.addColorStop(0.45, 'rgba(0,0,0,0.28)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function disposeTextureSet(set: TextureSet): void {
  set.map.dispose()
  set.normalMap.dispose()
  set.roughnessMap.dispose()
  set.aoMap.dispose()
}
