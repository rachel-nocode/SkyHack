import { describe, expect, it } from 'vitest'
import { AREAS, deliveryThrough } from '../sim/areas'
import type { RaceEvent } from '../sim/events'
import { RAZOR, TOLLKEEPER } from '../sim/foes'
import { Race } from '../sim/race'
import { Radio } from './radio'
import { ALWAYS, ENDING, PITCH, STORY, type Line } from './story'

const [GOLDEN] = AREAS
const race = new Race(1, deliveryThrough(GOLDEN))
const LAST_WAVE: RaceEvent = { type: 'waveCleared', number: GOLDEN.waves.length }

function tuned() {
  const radio = new Radio()
  radio.tune(STORY.golden)
  /** Everything that is said in the next few seconds. */
  const listen = (seconds: number) => {
    const heard: string[] = []
    const stop = radio.changes.listen((line) => { if (line) heard.push(line.text) })
    for (let t = 0; t < seconds; t += 0.1) radio.update(0.1)
    stop()
    return heard
  }
  return { radio, listen }
}

describe('the radio', () => {
  it('leaves room for the big words on the screen, and then says its line once', () => {
    const { radio, listen } = tuned()
    radio.hear({ type: 'wave', number: 2 }, race)
    expect(listen(1)).toEqual([])
    expect(listen(8)).toEqual(STORY.golden.cues.wave2?.map(({ text }) => text))
    radio.hear({ type: 'wave', number: 2 }, race)
    expect(listen(8)).toEqual([])
    expect(radio.line).toBeNull()
  })

  it('drops old news for something new', () => {
    const { radio, listen } = tuned()
    radio.hear({ type: 'wave', number: 2 }, race)
    radio.hear(LAST_WAVE, race)
    expect(listen(10)).toEqual(STORY.golden.cues.cleared?.map(({ text }) => text))
  })

  it('never talks about a gate that is already behind the rider', () => {
    const { radio, listen } = tuned()
    radio.hear(LAST_WAVE, race)
    listen(2.5)
    expect(radio.line).toBe(STORY.golden.cues.cleared?.[0])
    radio.hear({ type: 'finish' }, race)
    expect(radio.line).toBeNull()
    expect(listen(10)).toEqual([])
  })

  it('cuts off whoever has just been knocked out, and nobody else', () => {
    const lastRide = new Race(1, deliveryThrough(AREAS[4]))
    const [boss, razor] = [TOLLKEEPER, RAZOR].map((foe) => lastRide.addRival(foe, { meetAt: 0, leaveAt: Infinity, spacing: 4 }).id)
    const out = (rider: number): RaceEvent => ({ type: 'knockout', rider, cause: 'barrier', side: 1, overEdge: false, score: 0 })
    const { radio, listen } = tuned()
    radio.tune(STORY.dawn)
    radio.hear({ type: 'tankBurst', rider: boss, tank: 1, left: 2 }, lastRide)
    listen(2.5)
    radio.hear(out(razor), lastRide)
    expect(radio.line).toBe(STORY.dawn.cues.furious?.[0])
    radio.hear(out(boss), lastRide)
    expect(radio.line).toBeNull()
    expect(listen(10)).toEqual([])
  })

  it('does not talk about the battery while somebody else is talking', () => {
    const { radio, listen } = tuned()
    radio.hear({ type: 'wave', number: 2 }, race)
    listen(2.5)
    radio.hear({ type: 'chargeLow' }, race)
    expect(listen(10)).toEqual([])
    radio.hear({ type: 'chargeLow' }, race)
    expect(listen(10)).toEqual(ALWAYS.low?.map(({ text }) => text))
  })

  it('can already be talking when the next road begins', () => {
    const { radio } = tuned()
    radio.tune(STORY.thunderhead, STORY.thunderhead.cover)
    expect(radio.line).toBe(STORY.thunderhead.cover)
  })

  it('is quiet in the quick race', () => {
    const { radio, listen } = tuned()
    radio.tune(null)
    radio.hear({ type: 'wreck', cause: 'traffic', side: 1 }, new Race(1))
    expect(listen(5)).toEqual([])
  })
})

describe('the story', () => {
  const chapters = AREAS.map((area) => ({ area, chapter: STORY[area.id] }))
  const spoken = (cues: Partial<Record<string, readonly Line[]>>) => Object.values(cues).flatMap((lines) => lines ?? [])

  it('only has lines for moments that really come', () => {
    for (const { area, chapter } of chapters) {
      const waves = Object.keys(chapter.cues).filter((cue) => cue.startsWith('wave')).map((cue) => Number(cue.slice(4)))
      for (const wave of waves) expect(wave).toBeLessThanOrEqual(area.waves.length)
    }
  })

  it('never says more than anyone can read at 120 miles an hour', () => {
    const lines = [
      ...chapters.flatMap(({ chapter }) => [chapter.cover, ...spoken(chapter.cues)]), ...spoken(ALWAYS),
      ...ENDING.arrival.lines, ...ENDING.epilogue.lines,
    ]
    for (const { text } of lines) expect(text.length, text).toBeLessThanOrEqual(64)
    expect(PITCH.split(' ').length).toBeLessThanOrEqual(10)
  })
})
