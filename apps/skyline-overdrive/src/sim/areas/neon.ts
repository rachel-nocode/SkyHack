import { kicker } from '../courses'
import type { Area } from '../delivery'
import { CRUSHER, LINK, RAZOR, RUNNER, VESPER } from '../foes'
import { TRACK_START } from '../track'

/** Deep night in the narrow streets, where they come down from the rooftops. */
export const NEON: Area = {
  id: 'neon',
  name: 'Neon Quarter',
  drain: 0.0235,
  tempo: 0.82,
  course: {
    length: 4050,
    takeOver: 130,
    stretches: [{ id: 'neon', name: 'Neon Quarter', from: 0 }],
    bends: [
      { from: 170, to: 480, radius: -400 },
      { from: 600, to: 900, radius: 370 },
      { from: 1020, to: 1240, radius: -380 },
      { from: 1420, to: 1780, radius: 390 },
      { from: 1960, to: 2240, radius: -400 },
      { from: 2400, to: 2720, radius: -430 },
      { from: 2880, to: 3240, radius: 380 },
      { from: 3380, to: 3600, radius: -460 },
    ],
    elevation: [
      [TRACK_START, 10], [0, 6], [400, -4], [800, 2], [1200, -6], [1700, 6], [2200, -4], [2600, -10], [3000, 4], [3400, 12], [4050, 8],
    ],
    gaps: [],
    halls: [],
    bridges: [{ from: 1790, to: 1950 }],
    ramps: [kicker(540, 1.8), kicker(1300, -5.4), kicker(2320, 5.4), kicker(3300, -1.8)],
    pads: [{ s: 960, x: -1.8 }, { s: 1840, x: 5.4 }, { s: 2780, x: 1.8 }, { s: 3640, x: -1.8 }],
    pickups: [
      ['hammer', 420, 1.8], ['cell', 660, -5.4], ['repair', 940, 5.4], ['nitro', 1180, -1.8], ['cell', 1360, 1.8], ['nitro', 1620, 5.4], ['repair', 1900, -5.4],
      ['cell', 2140, 1.8], ['chain', 2300, -1.8], ['nitro', 2520, 5.4], ['cell', 2740, -5.4], ['repair', 2980, 1.8], ['nitro', 3180, -5.4], ['cell', 3420, 5.4],
    ],
  },
  waves: [
    {
      from: 150, at: 230, title: 'From above', note: 'Razors block. Kick to break it', attackers: 1, crowd: 6,
      foes: [{ foe: RAZOR, from: 'above', x: -1.8 }, { foe: LINK, from: 'behind', after: 2 }],
    },
    {
      from: 640, at: 1000, title: 'Boxed in', note: 'Let them close in, then brake. They hit each other', attackers: 2, crowd: 2,
      foes: [{ foe: CRUSHER, from: 'behind', x: -5.4 }, { foe: CRUSHER, from: 'behind', x: 5.4, after: 0.4 }],
    },
    {
      from: 1240, at: 1760, title: 'Rooftops', note: 'More of them, coming down', attackers: 2, crowd: 5,
      foes: [{ foe: RUNNER, from: 'above', x: 1.8 }, { foe: RAZOR, from: 'above', x: -5.4, after: 1 }, { foe: LINK, from: 'behind', after: 3 }],
    },
    {
      from: 2060, at: 2460, title: 'Vesper', note: 'She wants your place in the gang', attackers: 2, crowd: 3,
      foes: [{ foe: VESPER, from: 'ahead' }, { foe: CRUSHER, from: 'behind', x: 5.4, after: 5 }, { foe: RUNNER, from: 'above', after: 11 }],
    },
  ],
}
