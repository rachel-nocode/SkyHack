import type { Race, RaceInput } from '../sim/race'
import type { RaceEvent } from '../sim/events'
import { bakeBank, type Bank, type SoundName } from './bank'
import { bakeEngines, type EngineSet } from './engine-loops'
import { RaceAudio } from './race-audio'
import type { SectionId } from './song'

/**
 * The game's one way in to sound. Browsers only allow sound after a tap or a key press,
 * so everything is made ahead of time and switched on at that first touch.
 */
export class Sound {
  private bank: Bank | null = null
  private engines: EngineSet | null = null
  private context: AudioContext | null = null
  private audio: RaceAudio | null = null
  private wanted: SectionId | null = null
  private muted = false
  private touched = false

  async prepare(): Promise<void> {
    if (typeof OfflineAudioContext === 'undefined') return
    this.engines = bakeEngines()
    this.bank = await bakeBank()
    if (this.touched) this.unlock()
  }

  /** Call from any tap, click or key press. Never fails, because the press still has to do its job. */
  unlock(): void {
    this.touched = true
    if (!this.audio) this.switchOn()
    if (this.context?.state !== 'running') void this.context?.resume()
  }

  private switchOn(): void {
    const { bank, engines } = this
    if (!bank || !engines) return
    try {
      this.context = new AudioContext({ latencyHint: 'interactive' })
      this.audio = new RaceAudio(this.context, bank, engines)
    } catch (problem) {
      console.warn('No sound on this device.', problem)
      // One try is enough. Without this, every press would try again.
      this.bank = null
      return
    }
    this.audio.mixer.setMuted(this.muted)
    if (this.wanted) this.audio.music.cut(this.wanted, false)
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    this.audio?.mixer.setMuted(muted)
  }

  /** Silent while the page is hidden. */
  setAsleep(asleep: boolean): void {
    if (asleep) void this.context?.suspend()
    else if (this.touched) void this.context?.resume()
  }

  music(section: SectionId): void {
    this.wanted = section
    this.audio?.music.cut(section, false)
  }

  /** Keeps the music going through a moment when the page is too busy to do anything else. */
  holdOn(): void {
    this.audio?.music.holdOn()
  }

  /** Makes room for a new race. */
  reset(race: Race): void {
    this.audio?.reset(race)
  }

  play(name: SoundName, gain = 1): void {
    this.audio?.play(name, { gain, out: this.audio.mixer.menus })
  }

  handle(event: RaceEvent, race: Race): void {
    if (event.type === 'go') this.wanted = race.track.stretchAt(race.player.s).id
    this.audio?.handle(event, race)
  }

  thunder(distance: number): void {
    this.audio?.thunder(distance)
  }

  update(race: Race, input: RaceInput, volume: number, dt: number): void {
    this.audio?.update(race, input, volume, dt)
  }
}
