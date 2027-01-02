import { describe, expect, it } from 'vitest'
import { OVERDRIVE_SECONDS } from '../sim/overdrive'
import { SONG, STEPS_PER_BAR, type Section } from './song'
import { BAR_SECONDS, STEP, stepAt } from './soundtrack'

const sections = Object.entries(SONG) as Array<[string, Section]>

describe('the soundtrack is written correctly', () => {
  it.each(sections)('%s: every row is exactly one bar', (_, section) => {
    const rows = [...Object.values(section.drums), ...Object.values(section.fightDrums ?? {}), section.bass, section.chug, section.arp]
    for (const row of rows) if (row !== undefined) expect(row, row).toHaveLength(STEPS_PER_BAR)
  })

  it.each(sections)('%s: every bar of the tune fills the bar', (_, { lead = [] }) => {
    for (const bar of lead) expect(bar.reduce((sum, { steps }) => sum + steps, 0)).toBe(STEPS_PER_BAR)
  })

  it.each(sections)('%s: arpeggios only use notes the chords have', (_, { arp = '', chords }) => {
    const highest = Math.max(...[...arp].filter((mark) => mark !== '-').map(Number), 0)
    for (const { notes } of chords) expect(notes.length).toBeGreaterThan(highest)
  })

  it('overdrive ends with its last note', () => {
    expect(SONG.overdrive.chords.length * BAR_SECONDS).toBeCloseTo(OVERDRIVE_SECONDS, 2)
  })
})

describe('starting in the middle of a section', () => {
  it('starts with the first note when there is hardly anything to skip', () => {
    expect(stepAt(0)).toEqual({ bar: 0, step: 0, wait: 0 })
    expect(stepAt(0.02)).toMatchObject({ bar: 0, step: 0 })
  })

  it.each([0.1, 1, 2.47, 3.75, 3.99])('%f bars in, the rest still ends on time', (bars) => {
    const { bar, step, wait } = stepAt(bars)
    const left = wait + (4 * STEPS_PER_BAR - bar * STEPS_PER_BAR - step) * STEP
    expect(left).toBeCloseTo((4 - bars) * BAR_SECONDS, 6)
    // A note that is this late is still played.
    expect(Math.abs(wait)).toBeLessThanOrEqual(STEP / 2)
  })
})
