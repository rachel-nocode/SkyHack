import { lerp } from './math'

/**
 * Bends time for impact. A light tap freezes for a blink, a knockout stretches out.
 * A stronger effect always wins over a weaker one already running.
 */
export class SlowMotion {
  private scale = 1
  private hold = 0
  private recover = 0
  private recoverFor = 0

  start(scale: number, hold: number, recover: number): void {
    const longer = hold + recover >= this.hold + this.recover
    if (!longer) return
    this.scale = scale
    this.hold = hold
    this.recover = recover
    this.recoverFor = recover
  }

  /** Back to normal at once, to make room for something else. */
  stop(): void {
    this.hold = 0
    this.recover = 0
  }

  /** Takes real seconds, returns how fast race time should run. */
  tick(realDt: number): number {
    if (this.hold > 0) {
      this.hold -= realDt
      return this.scale
    }
    if (this.recover > 0) {
      this.recover -= realDt
      return lerp(1, this.scale, Math.max(0, this.recover) / this.recoverFor)
    }
    return 1
  }

  get active(): boolean {
    return this.hold > 0 || this.recover > 0
  }
}
