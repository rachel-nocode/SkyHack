import { describe, expect, it } from 'vitest'
import { isFree, type Patch } from './patch'

/** A headline of two lines in the middle of a phone's sky. */
const headline: Patch = { x: 195, y: 284, half: 120, tall: 74 }
const name = (x: number, y: number): Patch => ({ x, y, half: 30, tall: 20 })

describe('room for words', () => {
  it('has room anywhere while nothing else is on screen', () => {
    expect(isFree(name(195, 290), [])).toBe(true)
  })

  it('keeps a name from lying on a headline, whichever line it would touch', () => {
    for (const y of [220, 250, 284, 303]) expect(isFree(name(195, y), [headline])).toBe(false)
  })

  it('lets a name stand right below, above or beside it', () => {
    expect(isFree(name(195, 304), [headline])).toBe(true)
    expect(isFree(name(195, 210), [headline])).toBe(true)
    expect(isFree(name(345, 250), [headline])).toBe(true)
  })

  it('looks at every patch that is taken', () => {
    expect(isFree(name(60, 400), [headline, name(80, 395)])).toBe(false)
  })
})
