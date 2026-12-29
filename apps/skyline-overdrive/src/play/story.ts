import type { AreaId } from '../sim/delivery'

/** Every word of the story, in the order it is told. */

export type Speaker = 'doc' | 'wren' | 'boss' | 'toll' | 'salt' | 'pepper' | 'flare' | 'anvil' | 'vesper'

/** Who is talking, and the colour of their name. */
export const SPEAKERS: Record<Speaker, { name: string; tone: string }> = {
  doc: { name: 'Doc', tone: '#8fe4ff' },
  wren: { name: 'Wren', tone: '#ffb3cf' },
  boss: { name: 'The Tollkeeper', tone: '#ffb02e' },
  toll: { name: 'The Toll', tone: '#ffb02e' },
  salt: { name: 'Salt', tone: '#dfe7ef' },
  pepper: { name: 'Pepper', tone: '#ff8a7d' },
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

/** One area of the story. */
export interface Chapter {
  /** The page before the ride. */
  card: readonly Line[]
  /** Over the radio, on the way in. */
  arrival: readonly Line[]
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
    card: [
      { text: 'The road above the clouds belongs to a gang called the Toll. You are Nine, their best rider.' },
      { text: 'Tonight they sent you to fetch a box for the boss. A doctor stopped you at the door.' },
      { who: 'doc', text: 'That box isn’t his. Take it to First Light hospital. You have until sunrise.' },
      { who: 'doc', text: 'And Nine? Don’t look inside.' },
    ],
    arrival: [
      { who: 'doc', text: 'The box runs on the same power cells as their bikes.' },
      { who: 'doc', text: 'Knock them down and it charges. Don’t let it run flat.' },
    ],
    cues: {
      wave1: [{ who: 'toll', text: 'Nine is off the route. Get that box back.' }],
      wave3: [{ who: 'toll', text: 'It’s one rider. How hard can it be?' }],
      wave4: [{ who: 'salt', text: 'Nine? Tell me it isn’t true.' }, { who: 'pepper', text: 'Give us the box. We’ll say you fell.' }],
      cleared: [{ who: 'doc', text: 'That’s all of them. Get through the gate!' }],
    },
    ...GATE,
    won: 'They’ll have to go the long way round.',
    advice: 'Get close and hit first. Every rider you take down charges the box.',
  },
  thunderhead: {
    card: [
      { who: 'boss', text: 'Nine. That is my life on the back of your bike. Bring it home.' },
      { who: 'doc', text: 'Don’t answer him.' },
      { text: 'There is one more message. It is from Wren, the girl you ride home to.' },
      { who: 'wren', text: 'They gave me a room on the top floor! I can see your road from here. Come by after work?' },
    ],
    arrival: [{ who: 'doc', text: 'The storm took out the bridge ahead. You’ll have to jump it.' }],
    cues: {
      wave1: [{ who: 'toll', text: 'Fuses, get in front. Blow up the road if you have to.' }],
      wave2: [{ who: 'doc', text: 'That’s a car! Watch its lights, then hit the brakes.' }],
      wave4: [{ who: 'flare', text: 'You were always his favorite. Let’s see you burn.' }],
      cleared: [{ who: 'doc', text: 'The road is clear. Go, go!' }],
    },
    ...GATE,
    won: 'You jumped a broken bridge with a box on your back seat.',
    advice: 'When a car’s lights flash, hit the brakes. Let it find the wall.',
  },
  rustworks: {
    card: [
      { text: 'Below the storm lies Rustworks, the mill where the Toll builds its trucks.' },
      { who: 'boss', text: 'I paid more for that box than this whole road is worth. Do you know what it costs to jump a line?' },
      { who: 'doc', text: 'He is running out of time, Nine. He’s not the only one.' },
      { text: 'Something in the box is ticking. Or maybe that’s your own chest.' },
    ],
    arrival: [{ who: 'doc', text: 'Trucks ahead. They roll barrels. Hit them right back.' }],
    cues: {
      wave1: [{ who: 'toll', text: 'Close the mill. Nobody rides through.' }],
      wave4: [{ who: 'anvil', text: 'I built that bike, Nine. I know where it breaks.' }],
      cleared: [{ who: 'doc', text: 'You’re through! Keep going. Nine? Why are you slowing down?' }],
    },
    ...GATE,
    won: 'You left the mill in worse shape than you found it.',
    advice: 'Those barrels roll both ways. Swing at them.',
  },
  neon: {
    card: [
      { text: 'Past the mill, you stop. You look inside.' },
      { text: 'It’s a heart. It’s still beating.' },
      { who: 'doc', text: 'It was meant for Wren. She was next in line. He paid to go first.' },
      { who: 'doc', text: 'I couldn’t tell you. I needed you to ride steady.' },
      { who: 'wren', text: 'Nine? They say somebody is bringing one. They won’t say who.' },
    ],
    arrival: [{ who: 'doc', text: 'So now you know. Ride.' }],
    cues: {
      wave1: [{ who: 'toll', text: 'Razors, up on the roofs. Drop in on our friend.' }],
      wave2: [{ who: 'doc', text: 'Two cars! Let them close in, then brake.' }],
      wave4: [{ who: 'vesper', text: 'He promised me your place. All I have to do is take it.' }],
      furious: [{ who: 'vesper', text: 'You had everything! You threw it away for her?' }],
      cleared: [{ who: 'doc', text: 'One bridge left. They’re getting her ready.' }],
    },
    ...GATE,
    won: 'Vesper can keep your old place.',
    advice: 'Two cars, one on each side? Wait for them to lean in, then brake.',
  },
  dawn: {
    card: [
      { text: 'Twenty minutes to sunrise. One last stretch of road.' },
      { who: 'boss', text: 'Out of the way, all of you. I’ll do this myself.' },
      { text: 'He left his sickbed for the truck he had built for tonight.' },
      { who: 'wren', text: 'There’s one light out on the bridge. Please let it be you.' },
    ],
    arrival: [{ who: 'doc', text: 'The whole floor is awake. Just get here.' }],
    cues: {
      wave1: [{ who: 'toll', text: 'This is everyone we have left. Hold the road!' }],
      wave2: [{ who: 'boss', text: 'I built this road. Nobody leaves it without paying.' }, { who: 'doc', text: 'The tanks on his truck! Smash all four.' }],
      furious: [{ who: 'boss', text: 'That heart is mine! I paid for it!' }],
      cleared: [{ who: 'doc', text: 'He’s gone. Nothing between you and us now.' }, { who: 'wren', text: 'I see you!' }],
    },
    onwards: 'The hospital is just ahead',
    behind: 'First Light hospital, 6:12 AM',
    won: 'You made it.',
    advice: 'Don’t sit beside his truck. Go in, smash a tank, get out.',
  },
}

/** Said in any area, if there is nothing better to say. */
export const ALWAYS: Partial<Record<Cue, readonly Line[]>> = {
  low: [{ who: 'doc', text: 'The battery is almost flat. Take somebody down, now!' }],
  wreck: [{ who: 'doc', text: 'Nine! Get up! The box is still good. Go!' }],
  lost: [{ who: 'doc', text: 'It stopped. Nine, it stopped.' }],
}

/** After the last gate, page by page. */
export const ENDING = {
  hospital: [
    { text: 'They are waiting at the door. Someone takes the box, and runs.' },
    { who: 'doc', text: 'We have it from here, Nine. You can stop now.' },
  ],
  later: [
    { text: 'Six weeks later.' },
    { who: 'wren', text: 'So this is your road.' },
    { text: 'It’s everybody’s road now. No toll.' },
  ],
} satisfies Record<string, readonly Line[]>
