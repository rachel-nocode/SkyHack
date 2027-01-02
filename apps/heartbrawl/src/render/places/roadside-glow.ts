import * as THREE from 'three'
import { clamp01 } from '../../sim/math'
import type { Track } from '../../sim/track'
import type { Side } from '../../sim/rider'
import type { Tone } from './scenery'

/**
 * Everything that shines or burns beside the road, written down metre by metre. The road reads it back to
 * mirror each sign and each fire at the right spot, however far away it is.
 */

/** Dots along each side of the road. */
const DOTS = 2048
/** The brightest light a dot can hold. */
const BRIGHTEST = 12

export class RoadsideGlow {
  readonly texture: THREE.DataTexture
  /** Where the road starts, how long it is, and how many metres one dot covers. */
  readonly span = new THREE.Vector3(0, 1, 1)
  private readonly light = new Float32Array(DOTS * 2 * 3)
  private readonly tone = new THREE.Color()

  constructor() {
    this.texture = new THREE.DataTexture(new Uint8Array(DOTS * 2 * 4), DOTS * 2, 1, THREE.RGBAFormat)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.magFilter = THREE.LinearFilter
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
    this.texture.generateMipmaps = true
  }

  /** Forgets everything, to start on another road. */
  clear({ start, end }: Track): void {
    this.light.fill(0)
    this.span.set(start, end - start, (end - start) / DOTS)
  }

  /** A light at `s`, soft at its edges. `reach` is half its width in metres. */
  shine(s: number, side: Side, tone: Tone, reach = 2): void {
    const { x: start, z: metres } = this.span
    const middle = (s - start) / metres
    const wide = Math.max(reach / metres, 0.75)
    const offset = side === 1 ? DOTS : 0
    for (let dot = Math.max(0, Math.floor(middle - wide * 2)); dot <= Math.min(DOTS - 1, Math.ceil(middle + wide * 2)); dot += 1) {
      const power = Math.exp(-(((dot - middle) / wide) ** 2))
      for (let c = 0; c < 3; c += 1) this.light[(offset + dot) * 3 + c] += tone[c] * power
    }
  }

  /** Hands everything over to the graphics card. */
  finish(): void {
    const data = this.texture.image.data as Uint8Array
    for (let i = 0; i < DOTS * 2; i += 1) {
      this.tone.fromArray(this.light, i * 3)
      // Bright lights keep their colour instead of burning out to white.
      this.tone.multiplyScalar(1 / Math.max(BRIGHTEST, this.tone.r, this.tone.g, this.tone.b)).convertLinearToSRGB()
      data.set([this.tone.r, this.tone.g, this.tone.b, 1].map((value) => Math.round(clamp01(value) * 255)), i * 4)
    }
    this.texture.needsUpdate = true
  }

  dispose(): void {
    this.texture.dispose()
  }
}

/** What the road sees: the light beside it at `s`, blurred over `blur` metres. `side` is -1 on the left and 1 on the right. */
export const BESIDE = /* glsl */ `
uniform sampler2D uBeside;
uniform vec3 uBesideSpan;
vec3 beside(float s, float side, float blur) {
  float along = clamp((s - uBesideSpan.x) / uBesideSpan.y, 0.002, 0.998);
  return textureLod(uBeside, vec2(along * 0.5 + 0.25 + side * 0.25, 0.5), log2(max(blur / uBesideSpan.z, 1.0))).rgb * ${BRIGHTEST.toFixed(1)};
}
`
