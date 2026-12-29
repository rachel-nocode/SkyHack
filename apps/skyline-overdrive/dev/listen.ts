import { bakeBank, type Bank, type SoundName } from '../src/audio/bank'
import { bakeEngines, type EngineSet } from '../src/audio/engine-loops'
import { RaceAudio } from '../src/audio/race-audio'
import type { SectionId } from '../src/audio/song'
import { Autopilot } from '../src/sim/autopilot'
import { NEUTRAL_INPUT, Race } from '../src/sim/race'

/**
 * Developer-only page that renders the game's sound faster than real time, so levels can be
 * measured and a whole race can be listened to as a file. Never part of the built game.
 */

const RATE = 44100
let bank: Bank
let engines: EngineSet

/** Sixteen-bit WAV, as base64 so a script can save it. */
function toWav(channels: Float32Array[]): string {
  const [first] = channels
  const bytes = new DataView(new ArrayBuffer(44 + first.length * channels.length * 2))
  const text = (at: number, value: string) => [...value].forEach((char, i) => bytes.setUint8(at + i, char.charCodeAt(0)))
  text(0, 'RIFF')
  bytes.setUint32(4, bytes.byteLength - 8, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, channels.length, true)
  bytes.setUint32(24, RATE, true)
  bytes.setUint32(28, RATE * channels.length * 2, true)
  bytes.setUint16(32, channels.length * 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, bytes.byteLength - 44, true)
  for (let i = 0; i < first.length; i += 1) {
    channels.forEach((channel, c) => bytes.setInt16(44 + (i * channels.length + c) * 2, Math.max(-1, Math.min(1, channel[i])) * 32767, true))
  }
  let out = ''
  const raw = new Uint8Array(bytes.buffer)
  for (let i = 0; i < raw.length; i += 0x8000) out += String.fromCharCode(...raw.subarray(i, i + 0x8000))
  return btoa(out)
}

const channelsOf = (buffer: AudioBuffer) => Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))

/** Runs something many times a second while sound renders. */
async function render(seconds: number, setUp: (audio: RaceAudio) => (dt: number, time: number) => void): Promise<string> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE)
  const audio = new RaceAudio(ctx, bank, engines)
  const tick = setUp(audio)
  const dt = 1 / 40
  let time = 0
  const step = () => {
    tick(dt, time)
    time += dt
    if (time < seconds - dt) void ctx.suspend(time).then(step)
    void ctx.resume()
  }
  void ctx.suspend(0).then(step)
  return toWav(channelsOf(await ctx.startRendering()))
}

const listen = {
  async ready() {
    const from = performance.now()
    engines = bakeEngines()
    const enginesTook = performance.now() - from
    bank = await bakeBank()
    return { enginesTook, bankTook: performance.now() - from - enginesTook, names: Object.keys(bank) }
  },
  sound(name: SoundName) {
    return toWav(channelsOf(bank[name]))
  },
  loop(name: 'four' | 'twin' | number) {
    const { buffer } = typeof name === 'number' ? engines.player[name] : engines[name]
    return toWav(channelsOf(buffer))
  },
  section(id: SectionId, seconds: number, fight = 0, boost = 0) {
    return render(seconds, (audio) => {
      audio.music.cut(id)
      return () => audio.music.update({ fight, boost })
    })
  },
  /** A whole race, ridden by the autopilot. `part` picks out one layer for measuring. */
  race({ seed = 7, skill = 0.8, seconds = 95, part }: { seed?: number; skill?: number; seconds?: number; part?: 'music' | 'effects' | 'engines' | 'ambience' }) {
    return render(seconds, (audio) => {
      const race = new Race(seed)
      const pilot = new Autopilot(skill, seed)
      const { mixer } = audio
      if (part) for (const name of ['music', 'effects', 'engines', 'ambience'] as const) if (name !== part) mixer[name].gain.value = 0
      return (dt) => {
        const input = race.phase === 'racing' ? pilot.drive(race, dt) : NEUTRAL_INPUT
        race.step(dt, input)
        for (const event of race.drainEvents()) audio.handle(event, race)
        audio.update(race, input, 1, dt)
      }
    })
  },
}

declare global {
  interface Window { listen: typeof listen }
}
window.listen = listen
