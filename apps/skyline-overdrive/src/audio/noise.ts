import { Rng } from '../sim/rng'

export type NoiseColor = 'white' | 'pink' | 'brown' | 'crackle'

const SECONDS = 3
const made = new Map<string, AudioBuffer>()

const FILL: Record<NoiseColor, (data: Float32Array, rng: Rng) => void> = {
  white(data, rng) {
    for (let i = 0; i < data.length; i += 1) data[i] = rng.range(-1, 1)
  },
  /** Equal power in every octave: wind, breath, tyres. Paul Kellet's filter. */
  pink(data, rng) {
    let [a, b, c] = [0, 0, 0]
    for (let i = 0; i < data.length; i += 1) {
      const white = rng.range(-1, 1)
      a = 0.99765 * a + white * 0.099046
      b = 0.963 * b + white * 0.2965164
      c = 0.57 * c + white * 1.0526913
      data[i] = (a + b + c + white * 0.1848) * 0.24
    }
  },
  /** Mostly low end: thunder, explosions, road rumble. */
  brown(data, rng) {
    let last = 0
    for (let i = 0; i < data.length; i += 1) {
      last = (last + 0.02 * rng.range(-1, 1)) / 1.02
      data[i] = last * 3.4
    }
  },
  /** Sparse random ticks: gravel, sparks, rain on a visor. */
  crackle(data, rng) {
    for (let i = 0; i < data.length; i += 1) data[i] = rng.chance(0.004) ? rng.range(-1, 1) ** 3 : 0
  },
}

/** Three seconds of noise, made once and shared by everything that needs it. */
export function noise(color: NoiseColor, rate: number): AudioBuffer {
  const key = `${color}:${rate}`
  let buffer = made.get(key)
  if (!buffer) {
    const seam = Math.round(rate * 0.05)
    const raw = new Float32Array(SECONDS * rate + seam)
    FILL[color](raw, new Rng(color.length * 7919))
    buffer = toBuffer([seamless(raw, seam)], rate)
    made.set(key, buffer)
  }
  return buffer
}

/** Blends the extra samples at the end into the start, so the result loops without a click. */
export function seamless(raw: Float32Array, seam: number): Float32Array<ArrayBuffer> {
  const length = raw.length - seam
  const loop = raw.slice(0, length)
  for (let i = 0; i < seam; i += 1) {
    const turn = ((i / seam) * Math.PI) / 2
    loop[i] = raw[i] * Math.sin(turn) + raw[length + i] * Math.cos(turn)
  }
  return loop
}

export function toBuffer(channels: Float32Array<ArrayBuffer>[], rate: number): AudioBuffer {
  const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: rate })
  channels.forEach((data, i) => buffer.copyToChannel(data, i))
  return buffer
}

/**
 * How a big open space answers back: a wash of echoes that gets darker as it fades.
 * Unlike a recording, echoes only work at the exact rate the device plays at, and devices differ.
 */
export function bakeSpace(rate: number, seconds: number, brightness: number, ears: 1 | 2 = 2): AudioBuffer {
  const length = Math.round(seconds * rate)
  const channels = [1, 2].slice(0, ears).map((seed) => {
    const rng = new Rng(seed * 977)
    const data = new Float32Array(length)
    let soft = 0
    for (let i = 0; i < length; i += 1) {
      const t = i / length
      const open = brightness * (1 - t) ** 2 + 0.04
      soft += (rng.range(-1, 1) - soft) * open
      const early = Math.min(1, i / (rate * 0.02))
      data[i] = soft * (1 - t) ** 3.2 * early
    }
    return data
  })
  return toBuffer(channels, rate)
}
