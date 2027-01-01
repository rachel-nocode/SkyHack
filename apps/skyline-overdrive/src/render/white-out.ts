import type { Dazzle } from './dazzle'

/** How much of it is gone after a second. */
const FADE = 2.2

/** The picture goes white for a moment, like a camera going off in your face. */
export class WhiteOut {
  /** 0 to 1, how white the picture is. */
  light = 0
  private readonly dazzle: Dazzle

  constructor(dazzle: Dazzle) {
    this.dazzle = dazzle
  }

  flash(power: number): void {
    this.light = Math.max(this.light, power * this.dazzle.next())
  }

  update(dt: number): void {
    this.light = Math.max(0, this.light - dt * FADE)
  }
}
