import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Bank } from './bank'
import type { EngineSet } from './engine-loops'
import { Mixer } from './mixer'
import { Sound } from './sound'

vi.mock(import('./bank'), async (load) => ({ ...(await load()), bakeBank: async () => ({}) as Bank }))
vi.mock(import('./engine-loops'), () => ({ bakeEngines: () => ({}) as EngineSet }))

/** Just enough of a browser's sound system to plug things together. */
class Plug {
  connect(next: unknown) {
    return next
  }
}

/** Real browsers refuse echoes made for a different rate, and so does this. */
class PickyEcho extends Plug {
  constructor(ctx: { sampleRate: number }, { buffer }: { buffer: { sampleRate: number } }) {
    super()
    if (buffer.sampleRate !== ctx.sampleRate) throw new Error(`Made for ${buffer.sampleRate}, played at ${ctx.sampleRate}`)
  }
}

class Recording {
  readonly sampleRate: number
  constructor(options: { sampleRate: number }) {
    this.sampleRate = options.sampleRate
  }
  copyToChannel() {}
}

afterEach(() => vi.unstubAllGlobals())

describe('sound', () => {
  it.each([16000, 44100, 48000, 96000])('works on a device that plays %i samples a second', (sampleRate) => {
    for (const name of ['GainNode', 'DynamicsCompressorNode', 'BiquadFilterNode', 'WaveShaperNode']) vi.stubGlobal(name, Plug)
    vi.stubGlobal('ConvolverNode', PickyEcho)
    vi.stubGlobal('AudioBuffer', Recording)
    expect(() => new Mixer({ sampleRate, destination: new Plug() } as unknown as BaseAudioContext)).not.toThrow()
  })

  it('never stops a key press from doing its job, and gives up after one try', async () => {
    const broken = vi.fn(function () {
      throw new Error('No speakers')
    })
    vi.stubGlobal('OfflineAudioContext', class {})
    vi.stubGlobal('AudioContext', broken)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const sound = new Sound()
    await sound.prepare()
    sound.unlock()
    sound.unlock()
    expect(broken).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledOnce()
  })
})
