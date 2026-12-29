import { Rng } from '../sim/rng'
import { DRUMS, type DrumName } from './drums'
import { EFFECTS, type EffectName, type Recipe } from './effects'
import { Kit } from './kit'
import { toBuffer } from './noise'

export type SoundName = EffectName | DrumName
export type Bank = Record<SoundName, AudioBuffer>

const RATE = 44100

/** Turns a recipe into a finished recording, trimmed to a known loudness. */
async function bake(recipe: Recipe, seed: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(recipe.seconds * RATE), RATE)
  recipe.build(new Kit(ctx, ctx.destination, seed))
  const buffer = await ctx.startRendering()
  const data = buffer.getChannelData(0)
  let loudest = 0
  for (const value of data) loudest = Math.max(loudest, Math.abs(value))
  const scale = loudest > 0 ? recipe.peak / loudest : 0
  const fade = Math.round(RATE * 0.012)
  for (let i = 0; i < data.length; i += 1) data[i] *= scale * Math.min(1, (data.length - i) / fade)
  return buffer
}

/**
 * Makes every sound once, before the race. Playing a finished recording costs almost nothing,
 * so a phone can throw twenty at once without a stutter.
 */
export async function bakeBank(): Promise<Bank> {
  const recipes = Object.entries({ ...EFFECTS, ...DRUMS })
  const baked = await Promise.all(recipes.map(async ([name, recipe], i) => [name, await bake(recipe, 101 + i * 37)] as const))
  return Object.fromEntries(baked) as Bank
}

/**
 * How a big open space answers back: a wash of echoes that gets darker as it fades.
 * Unlike a recording, echoes only work at the exact rate the device plays at, and devices differ.
 */
export function bakeSpace(rate: number, seconds: number, brightness: number): AudioBuffer {
  const length = Math.round(seconds * rate)
  const channels = [1, 2].map((seed) => {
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
