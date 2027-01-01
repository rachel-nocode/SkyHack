import type { RaceEvent } from '../sim/events'
import type { Race } from '../sim/race'
import { Signal } from './signal'
import { ALWAYS, secondsToRead, SPEAKERS, type Chapter, type Cue, type Line } from './story'

/** Seconds from a big moment to the first word about it, so nobody has to read two things at once. */
const HOLD = 1.8
const PAUSE = 0.4
/** These can wait until everyone else is done talking. */
const POLITE: ReadonlySet<Cue> = new Set(['low', 'wreck'])

/** Voices on the radio during a ride. One line at a time, and a new moment always beats old news. */
export class Radio {
  /** What is being said right now. */
  line: Line | null = null
  readonly changes = new Signal<Line | null>()
  private chapter: Chapter | null = null
  private queue: Line[] = []
  private readonly said = new Set<Cue>()
  private wait = 0
  private left = 0

  /** Tunes in for a new ride, with somebody already talking or not. Without a chapter there is nobody on the air. */
  tune(chapter: Chapter | null, opening: Line | null = null): void {
    this.chapter = chapter
    this.said.clear()
    this.queue = []
    this.wait = 0
    this.say(opening)
  }

  hear(event: RaceEvent, race: Race): void {
    // Behind the gate, whatever was said about this road is old news. And nobody talks on from the tarmac.
    if (event.type === 'finish') this.hush(() => true)
    if (event.type === 'knockout') {
      const loser = race.rivals.find(({ id }) => id === event.rider)?.profile.name
      this.hush(({ who }) => who !== undefined && SPEAKERS[who].name === loser)
    }
    const { chapter, said } = this
    const cue = cueFor(event, race)
    if (!chapter || !cue || said.has(cue)) return
    const lines = chapter.cues[cue] ?? ALWAYS[cue]
    const busy = this.line !== null || this.queue.length > 0
    if (!lines || (busy && POLITE.has(cue))) return
    said.add(cue)
    this.queue = [...lines]
    this.wait = Math.max(this.wait, HOLD)
  }

  update(dt: number): void {
    if (this.line) {
      this.left -= dt
      if (this.left > 0) return
      this.wait = Math.max(this.wait, PAUSE)
      this.say(null)
      return
    }
    this.wait = Math.max(0, this.wait - dt)
    if (this.wait === 0 && this.queue.length > 0) this.say(this.queue.shift()!)
  }

  /** Cuts off these lines, or never lets them on the air. */
  private hush(these: (line: Line) => boolean): void {
    this.queue = this.queue.filter((line) => !these(line))
    if (this.line && these(this.line)) this.say(null)
  }

  private say(line: Line | null): void {
    if (line) this.left = secondsToRead(line)
    if (line === this.line) return
    this.line = line
    this.changes.emit(line)
  }
}

/** Which moment of the story this is, if it is one. */
function cueFor(event: RaceEvent, { goal }: Race): Cue | null {
  if (goal.kind !== 'delivery') return null
  switch (event.type) {
    case 'wave':
      return `wave${event.number}`
    case 'waveCleared':
      return event.number === goal.area.waves.length ? 'cleared' : null
    case 'leaderEnraged':
      return 'furious'
    case 'tankBurst':
      return event.left === 2 ? 'furious' : null
    case 'chargeLow':
      return 'low'
    case 'wreck':
      return 'wreck'
    case 'finish':
      return goal.lost ? 'lost' : null
    default:
      return null
  }
}
