/** What each class of device can afford. The game starts from a guess and adapts while it runs. */

export type QualityId = 'high' | 'medium' | 'low'

export interface Quality {
  id: QualityId
  /** Most device pixels drawn per screen pixel. */
  pixelRatio: number
  /** Most pixels in one picture. A bigger screen gets the same picture, only shown bigger. */
  pixels: number
  /** Edge smoothing samples. */
  samples: number
  shadowSize: number
  bloomLevels: number
  /** Samples used to streak the world at speed. */
  blurSteps: number
  textureSize: number
  cloudDetail: number
  cityDensity: number
  particles: number
  /** Metres between bridge cables. */
  cableStep: number
  /** How big the picture in a polished floor is, next to the one on screen. */
  mirror: number
}

export const QUALITY: Record<QualityId, Quality> = {
  high: {
    id: 'high', pixelRatio: 2, pixels: 3200 * 1800, samples: 4, shadowSize: 2048, bloomLevels: 6, blurSteps: 12,
    textureSize: 1024, cloudDetail: 1.25, cityDensity: 1, particles: 1, cableStep: 6.5, mirror: 0.6,
  },
  medium: {
    id: 'medium', pixelRatio: 1.75, pixels: 2560 * 1440, samples: 4, shadowSize: 1536, bloomLevels: 5, blurSteps: 8,
    textureSize: 1024, cloudDetail: 0.9, cityDensity: 0.8, particles: 0.7, cableStep: 7.5, mirror: 0.5,
  },
  low: {
    id: 'low', pixelRatio: 1.15, pixels: 1600 * 900, samples: 0, shadowSize: 1024, bloomLevels: 5, blurSteps: 6,
    textureSize: 512, cloudDetail: 0.6, cityDensity: 0.55, particles: 0.45, cableStep: 10, mirror: 0.4,
  },
}

/** How many pixels to draw for each one of a page this big. `screen` is how many the screen has for it. */
export function sharpness({ pixelRatio, pixels }: Quality, width: number, height: number, screen: number): number {
  return Math.min(screen, pixelRatio, Math.sqrt(pixels / (width * height)))
}

export function guessQuality(): Quality {
  const touch = window.matchMedia('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency || 4
  // Apple hides how many cores its phones have, but their graphics chips are strong.
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
  if (touch) return apple || cores >= 8 ? QUALITY.medium : QUALITY.low
  return apple || cores >= 8 ? QUALITY.high : QUALITY.medium
}
