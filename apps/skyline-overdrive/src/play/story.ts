import type { AreaId } from '../sim/delivery'

/** Every word of the story. It is told on the road, so there are few of them. */

export type Speaker = 'doc' | 'wren' | 'boss' | 'toll' | 'salt' | 'flare' | 'anvil' | 'vesper'

/** Who is talking, and the colour of their name. */
export const SPEAKERS: Record<Speaker, { name: string; tone: string }> = {
  doc: { name: 'Doc', tone: '#8fe4ff' },
  wren: { name: 'Wren', tone: '#ffb3cf' },
  boss: { name: 'The Tollkeeper', tone: '#ffb02e' },
  toll: { name: 'The Toll', tone: '#ffb02e' },
  salt: { name: 'Salt', tone: '#dfe7ef' },
  flare: { name: 'Flare', tone: '#ffb37a' },
  anvil: { name: 'Anvil', tone: '#e8d15a' },
  vesper: { name: 'Vesper', tone: '#ff86b8' },
}

/** Something that is said. With nobody's name on it, it is the story itself. */
export interface Line {
  who?: Speaker
  text: string
}

/** The moments in a ride that somebody has something to say about. */
export type Cue = `wave${number}` | 'furious' | 'cleared' | 'low' | 'wreck' | 'lost'

/** What you carry, and why it cannot wait. The one sentence on the start screen. */
export const PITCH = 'Get this heart to the hospital before it stops.'

/** One area of the story. */
export interface Chapter {
  /** The one sentence on the cover, while the road is being laid. */
  cover: Line
  cues: Partial<Record<Cue, readonly Line[]>>
  /** Where to go once the road is clear, and what is behind the rider when they get there. */
  onwards: string
  behind: string
  /** Under the rank, once the gate is shut. */
  won: string
  /** What Doc has to say to somebody who has to try again. */
  advice: string
}

const GATE = { onwards: 'Get to the gate', behind: 'The gate is shut behind you' }

/** Seconds it takes to notice a line and read it. */
export const secondsToRead = ({ text }: Line): number => 1.3 + text.length * 0.05

export const STORY: Record<AreaId, Chapter> = {
  golden: {
    cover: { text: PITCH },
    cues: {
      wave2: [{ who: 'toll', text: 'Nine took the boss’s heart! Get it back!' }],
      wave4: [{ who: 'salt', text: 'Nine? Tell me it isn’t true.' }],
      wave5: [{ who: 'toll', text: 'Nine is almost at the gate! Everybody, now!' }],
      cleared: [{ who: 'doc', text: 'That’s all of them. Get through the gate!' }],
    },
    ...GATE,
    won: 'They’ll have to go the long way round.',
    advice: 'Every rider you take down charges the heart.',
  },
  thunderhead: {
    cover: { who: 'doc', text: 'The storm took the bridge. Jump it.' },
    cues: {
      wave1: [{ who: 'boss', text: 'That is my life on the back of your bike, Nine.' }],
      wave3: [{ who: 'wren', text: 'I can see your road from my hospital bed. Ride safe, love.' }],
      wave4: [{ who: 'flare', text: 'You were always his favorite. Let’s see you burn.' }],
      cleared: [{ who: 'doc', text: 'The road is clear. Go, go!' }],
    },
    ...GATE,
    won: 'You jumped a broken bridge with a heart on the back.',
    advice: 'When a car’s lights flash, hit the brakes.',
  },
  rustworks: {
    cover: { who: 'doc', text: 'This is where the gang builds its trucks.' },
    cues: {
      wave3: [{ who: 'boss', text: 'I paid to go first. Do you know what that costs?' }],
      wave4: [{ who: 'anvil', text: 'I built that bike, Nine. I know where it breaks.' }],
      cleared: [{ who: 'doc', text: 'You’re through! Keep going.' }],
    },
    ...GATE,
    won: 'You left the mill in worse shape than you found it.',
    advice: 'Those barrels roll both ways, so swing at them.',
  },
  neon: {
    cover: { who: 'doc', text: 'I should have told you. The heart is for Wren.' },
    cues: {
      wave1: [{ who: 'toll', text: 'Razors, drop in on our friend.' }],
      wave3: [{ who: 'wren', text: 'They say somebody is bringing one. They won’t say who.' }],
      wave4: [{ who: 'vesper', text: 'He promised me your place. All I have to do is take it.' }],
      furious: [{ who: 'vesper', text: 'You threw it all away for her?' }],
      cleared: [{ who: 'doc', text: 'One bridge left. They’re getting her ready.' }],
    },
    ...GATE,
    won: 'Vesper can keep your old place.',
    advice: 'When two cars lean in, brake and let them hit each other.',
  },
  dawn: {
    cover: { who: 'boss', text: 'Nobody leaves my road without paying.' },
    cues: {
      wave1: [{ who: 'toll', text: 'This is everyone we have left. Hold the road!' }],
      furious: [{ who: 'boss', text: 'That heart is mine! I paid for it!' }],
      cleared: [{ who: 'wren', text: 'I see you! Come on!' }],
    },
    onwards: 'The hospital is just ahead',
    behind: 'First Light hospital, 6:12 AM',
    won: 'You made it.',
    advice: 'Go in, smash a tank, and get out again.',
  },
}

/** Said in any area, if there is nothing better to say. */
export const ALWAYS: Partial<Record<Cue, readonly Line[]>> = {
  low: [{ who: 'doc', text: 'The battery is almost flat. Take somebody down!' }],
  wreck: [{ who: 'doc', text: 'Nine! Get up! It’s still beating!' }],
  lost: [{ who: 'doc', text: 'It stopped. Nine, it stopped.' }],
}

/** One page of the ending. It turns by itself. */
export interface Page {
  lines: readonly Line[]
  /** Seconds for the picture alone, once everything has been read. */
  stay: number
}

/** At the doors of the hospital, and then on the road again. */
export const ENDING: { arrival: Page; epilogue: Page } = {
  arrival: { lines: [{ who: 'doc', text: 'We have it from here, Nine. You can stop now.' }], stay: 2 },
  epilogue: { lines: [{ text: 'Six weeks later.' }, { who: 'wren', text: 'So this is your road.' }], stay: 7 },
}
