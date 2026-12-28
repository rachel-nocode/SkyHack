class OverdriveAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private engineOsc: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private engineFilter: BiquadFilterNode | null = null
  private nitroGain: GainNode | null = null
  private nitroSrc: AudioBufferSourceNode | null = null
  private enabled = true
  private unlocked = false

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (this.master) this.master.gain.value = enabled ? 0.2 : 0
  }

  unlock(): void {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state === 'suspended') void ctx.resume()
    this.unlocked = true
    this.startEngine()
  }

  setEngine(rpm: number, boosting: boolean, playing: boolean): void {
    if (!this.engineOsc || !this.engineGain || !this.engineFilter || !this.ctx) return
    const now = this.ctx.currentTime
    const freq = 48 + rpm * 92 + (boosting ? 28 : 0)
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05)
    this.engineFilter.frequency.setTargetAtTime(420 + rpm * 1400, now, 0.08)
    this.engineGain.gain.setTargetAtTime(playing ? 0.07 + rpm * 0.05 : 0.02, now, 0.08)
    if (this.nitroGain) this.nitroGain.gain.setTargetAtTime(boosting && playing ? 0.08 : 0.0001, now, 0.06)
  }

  ui(): void {
    this.blip(520, 0.06, 'square', 0.08)
  }

  countdown(step: number): void {
    this.blip(step === 1 ? 680 : step === 2 ? 540 : 420, 0.12, 'square', 0.12)
  }

  start(): void {
    this.sweep(180, 520, 0.28, 'sawtooth', 0.1)
  }

  hit(): void {
    this.noise(0.16, 0.16)
    this.sweep(220, 70, 0.18, 'sawtooth', 0.12)
    this.blip(140, 0.1, 'square', 0.08)
  }

  whoosh(): void {
    this.noise(0.18, 0.08)
    this.sweep(600, 180, 0.16, 'triangle', 0.06)
  }

  crash(): void {
    this.noise(0.28, 0.18)
    this.sweep(160, 50, 0.3, 'sawtooth', 0.12)
  }

  nitroBurst(): void {
    this.sweep(240, 880, 0.22, 'sawtooth', 0.1)
  }

  end(): void {
    this.sweep(420, 140, 0.4, 'triangle', 0.1)
  }

  dispose(): void {
    this.stopEngine()
    if (this.ctx) void this.ctx.close()
    this.ctx = null
    this.master = null
    this.unlocked = false
  }

  private startEngine(): void {
    const ready = this.ready()
    if (!ready || this.engineOsc) return
    const { ctx, master } = ready
    this.engineOsc = ctx.createOscillator()
    this.engineGain = ctx.createGain()
    this.engineFilter = ctx.createBiquadFilter()
    this.engineOsc.type = 'sawtooth'
    this.engineOsc.frequency.value = 60
    this.engineFilter.type = 'lowpass'
    this.engineFilter.frequency.value = 700
    this.engineGain.gain.value = 0.02
    this.engineOsc.connect(this.engineFilter)
    this.engineFilter.connect(this.engineGain)
    this.engineGain.connect(master)
    this.engineOsc.start()

    const buffer = this.noiseBuffer(ctx, 1.2)
    this.nitroSrc = ctx.createBufferSource()
    this.nitroSrc.buffer = buffer
    this.nitroSrc.loop = true
    this.nitroGain = ctx.createGain()
    this.nitroGain.gain.value = 0.0001
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 900
    this.nitroSrc.connect(filter)
    filter.connect(this.nitroGain)
    this.nitroGain.connect(master)
    this.nitroSrc.start()
  }

  private stopEngine(): void {
    try {
      this.engineOsc?.stop()
      this.nitroSrc?.stop()
    } catch {
      // Already stopped.
    }
    this.engineOsc = null
    this.nitroSrc = null
    this.engineGain = null
    this.engineFilter = null
    this.nitroGain = null
  }

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      const Ctor = window.AudioContext
      if (!Ctor) return null
      this.ctx = new Ctor()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.enabled ? 0.2 : 0
      this.master.connect(this.ctx.destination)
    }
    return this.ctx
  }

  private ready(): { ctx: AudioContext; master: GainNode } | null {
    if (!this.enabled) return null
    const ctx = this.ensure()
    if (!ctx || !this.master) return null
    if (ctx.state === 'suspended') void ctx.resume()
    if (!this.unlocked && ctx.state !== 'running') return null
    return { ctx, master: this.master }
  }

  private blip(freq: number, duration: number, type: OscillatorType, gain: number): void {
    const ready = this.ready()
    if (!ready) return
    const { ctx, master } = ready
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    const now = ctx.currentTime
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g)
    g.connect(master)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  private sweep(from: number, to: number, duration: number, type: OscillatorType, gain: number): void {
    const ready = this.ready()
    if (!ready) return
    const { ctx, master } = ready
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    const now = ctx.currentTime
    osc.frequency.setValueAtTime(from, now)
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), now + duration)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(gain, now + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g)
    g.connect(master)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  private noise(duration: number, gain: number): void {
    const ready = this.ready()
    if (!ready) return
    const { ctx, master } = ready
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(ctx, duration)
    const g = ctx.createGain()
    g.gain.value = gain
    src.connect(g)
    g.connect(master)
    src.start()
  }

  private noiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    return buffer
  }
}

export const audio = new OverdriveAudio()
