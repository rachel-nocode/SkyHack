import { clamp01, damp } from '../sim/math'

/** Seconds between two readings. */
const EVERY = 0.1
/** Decibels over the usual noise of the hall: where a cheer begins, and where it counts in full. */
const CHEER = { from: 5, full: 20 }
/** How quickly the ear gets used to a hall that calms down, and to one that gets louder. */
const SETTLE = { down: 1.5, up: 0.04 }
/** Cheers are heard at once, and fade like an echo. */
const NEEDLE = { up: 14, down: 5 }
const SILENCE = -90

/** Turns sound into one number: how much louder than usual the hall is, from 0 to 1. */
export class CrowdMeter {
  private usual: number | null = null
  private loudness = 0

  /** Takes the last moment of sound, and the seconds since the one before. */
  hear(samples: Float32Array, dt: number): number {
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
    const level = Math.max(SILENCE, 10 * Math.log10(power))
    const usual = this.usual ?? level
    this.usual = damp(usual, level, level < usual ? SETTLE.down : SETTLE.up, dt)
    const cheer = clamp01((level - this.usual - CHEER.from) / (CHEER.full - CHEER.from))
    this.loudness = damp(this.loudness, cheer, cheer > this.loudness ? NEEDLE.up : NEEDLE.down, dt)
    return this.loudness
  }
}

/**
 * Switches the microphone on, and says ten times a second how loud the crowd is. That number is all that ever
 * leaves this function: the sound itself is not kept, and goes nowhere. Fails when there is no microphone, or
 * when we may not use it. Call the result to switch it off again.
 */
export async function listenToCrowd(heard: (loudness: number) => void): Promise<() => void> {
  // The game plays out of the same computer, so its own sound is taken out. The crowd's is left alone.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } })
  const ctx = new AudioContext()
  const ear = new AnalyserNode(ctx, { fftSize: 2048 })
  ctx.createMediaStreamSource(stream).connect(ear)
  const samples = new Float32Array(ear.fftSize)
  const meter = new CrowdMeter()
  const timer = window.setInterval(() => {
    ear.getFloatTimeDomainData(samples)
    heard(meter.hear(samples, EVERY))
  }, EVERY * 1000)
  return () => {
    window.clearInterval(timer)
    stream.getTracks().forEach((track) => track.stop())
    void ctx.close()
  }
}
