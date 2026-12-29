import { clamp, damp } from '../sim/math'

const TOO_SLOW = 1 / 47
const SMOOTH = 1 / 56
const SMALLEST = 0.5
const CHECK_EVERY = 40
const MOST_PATIENT = 200

/**
 * Keeps the game smooth on any device. When frames run late it draws fewer pixels,
 * and when all is smooth it carefully tries more again.
 */
export class FramePacer {
  /** Share of full resolution to draw at. */
  scale = 1
  /** Set to hold the resolution still, for screenshots. */
  locked = false
  private average = 1 / 60
  private frames = 0
  private smoothFor = 0
  /** Smooth checks in a row before trying more pixels. Doubles whenever trying turned out badly. */
  private patience = 3
  private trying = false
  /** Frames slower than this mean fewer pixels. Grows on devices that can't go faster whatever is drawn. */
  private limit = TOO_SLOW
  /** How long frames took the last time every pixel was drawn. */
  private atFull = 0

  /** Takes how long the last frame took. Returns true when the scale changed. */
  note(seconds: number): boolean {
    // Long gaps are the tab waking up, not a slow device.
    if (this.locked || seconds > 0.4) return false
    this.average = damp(this.average, seconds, 5, seconds)
    this.frames += 1
    if (this.frames < CHECK_EVERY) return false
    this.frames = 0
    const before = this.scale
    if (before === 1) this.atFull = this.average
    // Quicker than it seemed able to be, so a slow start is over or a battery saver is off. Aim high again.
    if (this.average < this.limit * 0.7) this.limit = TOO_SLOW
    if (this.average > this.limit) {
      if (before > SMALLEST) this.ease(0.84)
      else if (this.average > this.atFull * 0.9) this.accept()
    } else if (this.average < SMOOTH && before < 1) {
      this.smoothFor += 1
      if (this.smoothFor >= this.patience) this.ease(1.09)
    }
    return Math.abs(before - this.scale) > 0.01
  }

  private ease(by: number): void {
    const more = by > 1
    if (!more && this.trying) this.patience = Math.min(MOST_PATIENT, this.patience * 2)
    this.trying = more
    this.smoothFor = 0
    this.scale = clamp(this.scale * by, SMALLEST, 1)
  }

  /**
   * Fewer pixels changed nothing, so something else sets the speed: a battery saver or a television
   * that only shows 30 pictures a second, for one. Then the picture may as well be sharp.
   */
  private accept(): void {
    this.limit = this.average * 1.3
    this.scale = 1
  }

  /** True when even the smallest picture is too much for this device. */
  get struggling(): boolean {
    return this.average > 1 / 28 && (this.scale <= SMALLEST || this.limit > TOO_SLOW)
  }
}
