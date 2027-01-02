import { describe, expect, it } from 'vitest'
import { qrCode } from './qr'

/** One number for a whole code. A single wrong square changes it. */
const fingerprint = (code: readonly boolean[][]): string =>
  (code.flat().reduce((sum, dark) => Math.imul(sum ^ Number(dark), 0x01000193), 0x811c9dc5) >>> 0).toString(16)

const LINK = 'https://example.com/#'

describe('a square code', () => {
  /**
   * Two programs that read codes, ZXing and jsQR, gave each of these texts back letter for letter.
   * After any change to how codes are drawn, let them read the new ones before writing down new numbers.
   */
  it('still looks the way it did when it was last read back', () => {
    const read: ReadonlyArray<readonly [text: string, print: string]> = [
      ['HTTPS://EXAMPLE.COM/', 'e992d86f'],
      [`${LINK}0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ`, 'f8b6a41f'],
      [LINK + 'SKY9'.repeat(450), 'c439e9bb'],
      [`Every letter counts: ${'öäü€ '.repeat(40)}`, '160e0861'],
    ]
    for (const [text, print] of read) expect(fingerprint(qrCode(text))).toBe(print)
  })

  it('takes less room for capitals and numbers, which is why links to rides are made of them', () => {
    const ride = 'SKY9'.repeat(150)
    expect(qrCode(LINK + ride).length).toBe(73)
    expect(qrCode(LINK + ride.toLowerCase()).length).toBe(85)
  })

  it('says so when a text is too long', () => {
    expect(() => qrCode(LINK + 'A'.repeat(2100))).toThrow('Too long for a code')
  })
})
