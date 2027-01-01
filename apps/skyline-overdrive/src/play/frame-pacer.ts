import { clamp } from '../sim/math'

/** Most screens show 60 pictures a second. */
const USUAL_PACE = 1 / 60
/** Too slow is when a picture takes this many times as long as it should. Then about one in ten comes too late. */
const TOO_SLOW = 1.1
/** Smooth is less than this. Then hardly any does. */
const SMOOTH = 1.04
const SMALLEST = 0.5
/** Looks at how it went after this many pictures, or after this many seconds if they take very long. */
const CHECK_EVERY = 40
const CHECK_WITHIN = 1
/** The steps towards fewer pixels are at least this big. */
const LESS = 0.84
/** And this is the careful step towards more. */
const MORE = 1.09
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
  private average = USUAL_PACE
  /** How long a frame should take. Grows on devices that can't go faster whatever is drawn. */
  private pace = USUAL_PACE
  /** How long frames took the last time every pixel was drawn. */
  private atFull = 0
  private smoothFor = 0
  /** Smooth checks in a row before trying more pixels. Doubles whenever trying turned out badly. */
  private patience = 3
  private trying = false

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
    this.judge()
    return Math.abs(before - this.scale) > 0.01
  }

  private judge(): void {
    const { average, scale } = this
    if (scale === 1) this.atFull = average
    // Quicker than it seemed able to be, so a slow start is over or a battery saver is off. Aim high again.
    if (average < this.pace * 0.8) this.pace = USUAL_PACE
    const smooth = average < this.pace * SMOOTH
    if (this.trying && !smooth) {
      // That was a bit too much, so back to where it was smooth.
      this.patience = Math.min(MOST_PATIENT, this.patience * 2)
      this.change(1 / MORE)
    } else if (average > this.pace * TOO_SLOW) {
      // The later the pictures come, the bigger the step.
      if (scale > SMALLEST) this.change(Math.min(LESS, Math.sqrt(this.pace / average)))
      else if (average > this.atFull * 0.9) this.accept()
    } else if (smooth && scale < 1) {
      this.trying = false
      this.smoothFor += 1
      if (this.smoothFor >= this.patience) this.change(MORE)
    }
  }

  private change(by: number): void {
    this.trying = by > 1
    this.smoothFor = 0
    this.scale = clamp(this.scale * by, SMALLEST, 1)
  }

  /**
   * Fewer pixels changed nothing, so something else sets the pace: a battery saver or a television
   * that only shows 30 pictures a second, for one. Then the picture may as well be sharp.
   */
  private accept(): void {
    this.pace = this.average
    this.scale = 1
  }

  /** True when even the smallest picture is too much for this device. */
  get struggling(): boolean {
    return this.average > 1 / 28 && (this.scale <= SMALLEST || this.pace > USUAL_PACE)
  }
}
