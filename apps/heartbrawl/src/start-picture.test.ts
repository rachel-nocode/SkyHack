import { describe, expect, it } from 'vitest'
import { layoutFor, photoFor, shapeOf, TICKET } from './start-picture'

/** From a phone held upright to a screen as wide as two. */
const SCREENS = [9 / 21, 390 / 664, 3 / 4, 1, 23 / 20, 4 / 3, 16 / 10, 16 / 9, 844 / 340, 32 / 9]

describe('the start picture', () => {
  it('turns over at the same shape as the styles', () => {
    // `max-aspect-ratio: 23 / 20` still counts a window of 920 by 800.
    expect(shapeOf(920 / 800)).toBe('tall')
    expect(shapeOf(921 / 800)).toBe('wide')
  })

  it.each(SCREENS)('fits a screen %f times as wide as it is high', (aspect) => {
    const { shape, heart, box, ticket } = layoutFor(aspect)
    for (const side of [-0.5, 0.5]) {
      expect(heart.x + side * box).toBeGreaterThanOrEqual(0)
      expect(heart.x + side * box).toBeLessThanOrEqual(aspect)
    }
    expect(Math.min(ticket.x, ticket.y)).toBeGreaterThanOrEqual(0)
    expect(ticket.x + TICKET[shape].wide * ticket.unit).toBeLessThanOrEqual(aspect)
    expect(ticket.y + TICKET[shape].high * ticket.unit).toBeLessThanOrEqual(1)
  })

  it.each(SCREENS)('covers a screen %f times as wide as it is high with its photo', (aspect) => {
    const { x, y, wide, high } = photoFor(layoutFor(aspect), aspect)
    // A hair's breadth of the height, for rounding.
    const hair = 1e-9
    expect(Math.max(x, y)).toBeLessThanOrEqual(hair)
    expect(x + wide).toBeGreaterThanOrEqual(aspect - hair)
    expect(y + high).toBeGreaterThanOrEqual(1 - hair)
  })
})
