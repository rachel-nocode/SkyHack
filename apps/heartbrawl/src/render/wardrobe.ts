import type * as THREE from 'three'
import { paintBikeLivery, paintSuitLivery, type Livery, type SuitCanvas } from './livery'

/** The painted canvases one look wears. */
export interface Outfit {
  bike: THREE.Texture
  suit: THREE.Texture
}

/** Paints every look once, however many of the gang wear it. */
export class Wardrobe {
  private readonly outfits = new Map<string, Outfit>()
  private readonly layout: SuitCanvas
  /** Dots along each side of a canvas. */
  private readonly size: number

  constructor(layout: SuitCanvas, size: number) {
    this.layout = layout
    this.size = size
  }

  outfit(livery: Livery, sharpness = 1): Outfit {
    let outfit = this.outfits.get(livery.name)
    if (!outfit) {
      const size = this.size * sharpness
      outfit = { bike: paintBikeLivery(livery, size), suit: paintSuitLivery(livery, this.layout, size) }
      this.outfits.set(livery.name, outfit)
    }
    return outfit
  }

  discard({ name }: Livery): void {
    const outfit = this.outfits.get(name)
    if (!outfit) return
    outfit.bike.dispose()
    outfit.suit.dispose()
    this.outfits.delete(name)
  }

  dispose(): void {
    for (const { bike, suit } of this.outfits.values()) {
      bike.dispose()
      suit.dispose()
    }
    this.outfits.clear()
  }
}
