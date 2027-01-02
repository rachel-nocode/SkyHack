import { DRUMS, type DrumName } from './drums'
import { EFFECTS, type EffectName, type Recipe } from './effects'
import { Kit } from './kit'

export type SoundName = EffectName | DrumName
export type Bank = Record<SoundName, AudioBuffer>

const RATE = 44100
/** How hard effects are squeezed. The weight of a blow has to last longer than its first spike to be heard. */
const PRESS = 1.9

/** Turns a recipe into a finished recording, trimmed to a known loudness. */
async function bake(recipe: Recipe, seed: number, press = 0): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(recipe.seconds * RATE), RATE)
  recipe.build(new Kit(ctx, ctx.destination, seed))
  const buffer = await ctx.startRendering()
  const data = buffer.getChannelData(0)
  let loudest = 0
  for (const value of data) loudest = Math.max(loudest, Math.abs(value))
  const fade = Math.round(RATE * 0.012)
  for (let i = 0; i < data.length; i += 1) {
    const value = loudest > 0 ? data[i] / loudest : 0
    const pressed = press ? Math.tanh(value * press) / Math.tanh(press) : value
    data[i] = pressed * recipe.peak * Math.min(1, (data.length - i) / fade)
  }
  return buffer
}

/** Goes by the name, so a sound stays exactly as it is when others come and go. */
const seedOf = (name: string) => [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 65521, 7)

/**
 * Makes every sound once, before the race. Playing a finished recording costs almost nothing,
 * so a phone can throw twenty at once without a stutter.
 */
export async function bakeBank(): Promise<Bank> {
  const recipes = Object.entries({ ...EFFECTS, ...DRUMS })
  const baked = await Promise.all(recipes.map(async ([name, recipe]) => [name, await bake(recipe, seedOf(name), name in EFFECTS ? PRESS : 0)] as const))
  return Object.fromEntries(baked) as Bank
}
