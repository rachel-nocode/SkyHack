import { describe, expect, it } from 'vitest'
import { OVERDRIVE_SECONDS } from '../sim/overdrive'
import { SONG, STEPS_PER_BAR, type Section } from './song'
import { BAR_SECONDS } from './soundtrack'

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
