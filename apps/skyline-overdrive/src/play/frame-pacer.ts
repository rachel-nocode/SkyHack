import { clamp } from '../sim/math'

/** Most screens show 60 pictures a second. */
const AIM = 1 / 60
/** Pictures take this long when about one in six comes too late. */
const TOO_SLOW = 1 / 52
/** And this long when hardly any does. */
const SMOOTH = 1 / 58
const SMALLEST = 0.5
/** Looks at how it went after this many pictures, or after this many seconds if they take very long. */
const CHECK_EVERY = 40
const CHECK_WITHIN = 1
/** One careful step towards more pixels. */
const A_BIT_MORE = 1.09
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
  private frames = 0
  private time = 0
  private longest = 0
  /** How long a frame took, the last time somebody looked. */
  private average = AIM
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
    if (this.locked) return false
    this.frames += 1
    this.time += seconds
    this.longest = Math.max(this.longest, seconds)
    // One hiccup or a tab waking up does not make a slow device, so the longest frame does not count.
    const counted = this.time - this.longest
    if (this.frames < CHECK_EVERY && counted < CHECK_WITHIN) return false
    this.average = counted / (this.frames - 1)
    this.frames = 0
    this.time = 0
    this.longest = 0
    const before = this.scale
    if (before === 1) this.atFull = this.average
    // Quicker than it seemed able to be, so a slow start is over or a battery saver is off. Aim high again.
    if (this.average < this.limit * 0.7) this.limit = TOO_SLOW
    if (this.average > this.limit) this.hurry()
    else if (this.average < SMOOTH && before < 1) {
      this.smoothFor += 1
      if (this.smoothFor >= this.patience) this.change(A_BIT_MORE)
    }
    return Math.abs(before - this.scale) > 0.01
  }

  /** Too slow. The later the pictures come, the bigger the step. */
  private hurry(): void {
    if (this.trying) {
      // That was a bit too much, so back to where it was smooth.
      this.patience = Math.min(MOST_PATIENT, this.patience * 2)
      this.change(1 / A_BIT_MORE)
    } else if (this.scale > SMALLEST) this.change(Math.min(0.84, Math.sqrt(AIM / this.average)))
    else if (this.average > this.atFull * 0.9) this.accept()
  }

  private change(by: number): void {
    this.trying = by > 1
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
