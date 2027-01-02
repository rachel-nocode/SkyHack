import { afterEach, expect, it, vi } from 'vitest'
import { bakeEngines, type EngineLoop } from './engine-loops'

/** Just enough of a recording to look inside it. */
class Recording {
  data = new Float32Array()
  readonly sampleRate: number
  constructor({ sampleRate }: { sampleRate: number }) {
    this.sampleRate = sampleRate
  }
  copyToChannel(data: Float32Array<ArrayBuffer>) {
    this.data = data
  }
}

/** The lowest note a phone's speaker can play, more or less. */
const PHONE = 380

/** How much of the engine is one single note that a phone can play, from 0 to 1. */
function whine({ buffer, rpm }: EngineLoop): number {
  const { data, sampleRate } = buffer as unknown as Recording
  const cycles = Math.round((data.length / sampleRate) * (rpm / 120))
  const all = data.reduce((sum, value) => sum + value * value, 0) / data.length
  let loudest = 0
  for (let overtone = Math.ceil((PHONE * 120) / rpm); overtone <= 24; overtone += 1) {
    const turn = (2 * Math.PI * overtone * cycles) / data.length
    let [x, y] = [0, 0]
    data.forEach((value, i) => {
      x += value * Math.cos(turn * i)
      y += value * Math.sin(turn * i)
    })
    loudest = Math.max(loudest, (2 * (x * x + y * y)) / data.length ** 2)
  }
  return loudest / all
}

afterEach(() => vi.unstubAllGlobals())

it('growls, and never settles on one long note like a vacuum cleaner', () => {
  vi.stubGlobal('AudioBuffer', Recording)
  const { player, four } = bakeEngines()
  for (const engine of [...player, four]) expect(whine(engine)).toBeLessThan(0.2)
})
