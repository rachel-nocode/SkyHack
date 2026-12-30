import { describe, expect, it } from 'vitest'
import type { GhostRide } from '../sim/ghost'
import type { QuickRace, RaceStats } from '../sim/quick-race'
import { rideOut } from '../sim/test-rides'
import { linkTo, readRide, writeRide } from './ghost-link'

function ride(seed: number, skill: number, tag = 'ACE'): GhostRide {
  const { stats } = rideOut(seed, skill).race.goal as QuickRace
  return { tag, ...(stats as RaceStats).recording }
}

const RIDES = ([[1, 0.1], [2, 0.4], [3, 0.7], [4, 1], [7, 0.1], [11, 0.4]] as const).map(([seed, skill]) => ride(seed, skill))

/** The same text with one letter wrong. */
const smudge = (text: string, at: number) => text.slice(0, at) + (text[at] === 'Z' ? '0' : 'Z') + text.slice(at + 1)

describe('a ride in a link', () => {
  it('comes out exactly as it went in', () => {
    for (const whole of RIDES) expect(readRide(writeRide(whole))).toEqual(whole)
  })

  it('is short enough for a code that a phone can scan', () => {
    for (const whole of RIDES) expect(linkTo(writeRide(whole)).length).toBeLessThan(700)
  })

  it('is letters and numbers only, and survives being shouted or whispered', () => {
    const text = writeRide(RIDES[0])
    expect(text).toMatch(/^[0-9A-Z]+$/)
    expect(readRide(text.toLowerCase())).toEqual(RIDES[0])
  })

  it('is refused when a letter is wrong or missing', () => {
    const text = writeRide(RIDES[3])
    for (let at = 0; at < text.length; at += 1) expect(readRide(smudge(text, at))).toBeNull()
    for (const cut of [1, 2, 50, text.length - 4]) expect(readRide(text.slice(0, -cut))).toBeNull()
  })

  it('is refused when it is something else altogether', () => {
    for (const text of ['', 'crowd', 'ABC', 'HELLO THERE', '%00%00', 'Z'.repeat(600), '0'.repeat(9000)]) expect(readRide(text)).toBeNull()
  })

  it('keeps rude words off the road', () => {
    expect(readRide(writeRide({ ...RIDES[0], tag: 'ASS' }))).toBeNull()
  })
})
