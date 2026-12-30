/** A guess that is this certain. */
const SURE = 0x10000
/** How many answers a guess is based on, at the most. Older ones fade away. */
const MEMORY = 24

/** How likely a yes is, going by the answers so far. The first few teach it the most. */
class Guess {
  yes = SURE / 2
  private lessons = 1

  learn(answer: boolean): void {
    this.lessons = Math.min(this.lessons + 1, MEMORY)
    this.yes += Math.trunc(((answer ? SURE : 0) - this.yes) / this.lessons)
  }
}

/**
 * Packs the answers to a long list of yes or no questions into very few bytes.
 *
 * All the answers together make one enormous number. Every question splits the numbers that are still
 * possible in two: a big part for the answer that was to be expected, and a small part for a surprise.
 * So answers without a surprise take up next to no room. It learns what to expect along the way,
 * separately for every kind of question.
 */
export abstract class Squeeze {
  private readonly guesses = new Map<string, Guess>()
  protected low = 0
  protected high = 0xffffffff

  /** The packer gets told the answer. The unpacker finds out what it was, as long as it asks the same questions. */
  ask(kind: string, answer = false): boolean {
    let guess = this.guesses.get(kind)
    if (!guess) this.guesses.set(kind, (guess = new Guess()))
    const middle = this.low + Math.floor(((this.high - this.low) * guess.yes) / SURE)
    const yes = this.decide(middle, answer)
    if (yes) this.high = middle
    else this.low = middle + 1
    guess.learn(yes)
    // Once the first byte of the number is certain, it can go.
    while (this.low >>> 24 === this.high >>> 24) {
      this.shift(this.low >>> 24)
      this.low = (this.low << 8) >>> 0
      this.high = ((this.high << 8) | 0xff) >>> 0
    }
    return yes
  }

  /** A yes is everything up to the middle. */
  protected abstract decide(middle: number, answer: boolean): boolean
  protected abstract shift(byte: number): void
}

export class Packer extends Squeeze {
  private readonly bytes: number[] = []

  protected decide(_middle: number, answer: boolean): boolean {
    return answer
  }

  protected shift(byte: number): void {
    this.bytes.push(byte)
  }

  /** One more byte says which of the numbers that are left it was. */
  finish(): number[] {
    return [...this.bytes, this.high >>> 24]
  }
}

export class Unpacker extends Squeeze {
  private readonly bytes: readonly number[]
  private next = 0
  private value = 0

  constructor(bytes: readonly number[]) {
    super()
    this.bytes = bytes
    for (let i = 0; i < 4; i += 1) this.shift()
  }

  protected decide(middle: number): boolean {
    return this.value <= middle
  }

  protected shift(): void {
    this.value = ((this.value << 8) | (this.bytes[this.next] ?? 0)) >>> 0
    this.next += 1
  }
}
