import { damp } from '../sim/math'

const TOO_SLOW = 1 / 47
const SMOOTH = 1 / 56
const SMALLEST = 0.5
const CHECK_EVERY = 40

/**
 * Keeps the game smooth on any device. When frames run late it draws fewer pixels,
 * and when there is time to spare it carefully adds them back.
 */
export class FramePacer {
  /** Share of full resolution to draw at. */
  scale = 1
  /** Set to hold the resolution still, for screenshots. */
  locked = false
  private average = 1 / 60
  private frames = 0
  private smoothFor = 0
  private ceiling = 1

  /** Takes how long the last frame took. Returns true when the scale changed. */
  note(seconds: number): boolean {
    // Long gaps are the tab waking up, not a slow device.
    if (this.locked || seconds > 0.4) return false
    this.average = damp(this.average, seconds, 5, seconds)
    this.frames += 1
    if (this.frames < CHECK_EVERY) return false
    this.frames = 0
    const before = this.scale
    if (this.average > TOO_SLOW) {
      this.ceiling = Math.max(SMALLEST, this.scale * 0.94)
      this.scale = Math.max(SMALLEST, this.scale * 0.84)
      this.smoothFor = 0
    } else if (this.average < SMOOTH) {
      this.smoothFor += 1
      if (this.smoothFor >= 6 && this.scale < this.ceiling) {
        this.scale = Math.min(this.ceiling, this.scale * 1.08)
        this.smoothFor = 0
      }
    }
    return Math.abs(before - this.scale) > 0.01
  }

  /** True when even the smallest picture is too much for this device. */
  get struggling(): boolean {
    return this.scale <= SMALLEST && this.average > 1 / 32
  }
}
