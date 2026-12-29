import { kicker } from '../courses'
import type { Area } from '../delivery'
import { BRUISER, PEPPER, RUNNER, SALT } from '../foes'
import { TRACK_START } from '../track'

/** Sunset over the towers. The gang has only just noticed what is missing. */
export const GOLDEN: Area = {
  id: 'golden',
  name: 'Golden Mile',
  drain: 0.0165,
  tempo: 1,
  course: {
    length: 3500,
    takeOver: 130,
    stretches: [{ id: 'golden', name: 'Golden Mile', from: 0 }, { id: 'atrium', name: 'The Atrium', from: 1560 }],
    bends: [
      { from: 220, to: 600, radius: 500 },
      { from: 820, to: 1220, radius: -400 },
      { from: 1360, to: 1500, radius: 440 },
      { from: 1900, to: 2260, radius: 420 },
      { from: 2420, to: 2860, radius: -430 },
      { from: 2980, to: 3160, radius: 520 },
    ],
    elevation: [
      [TRACK_START, 14], [0, 10], [400, 2], [800, 12], [1100, 16], [1500, 3], [1760, 2], [2100, 10], [2500, 22], [2800, 20], [3200, 8], [3500, 6],
    ],
    gaps: [],
    halls: [{ from: 1590, to: 1730 }],
    bridges: [{ from: 2470, to: 2790 }],
    ramps: [kicker(700, 5.4), kicker(1850, -1.8), kicker(2900, 1.8)],
    pads: [{ s: 760, x: -1.8 }, { s: 1540, x: 1.8 }, { s: 2360, x: -5.4 }, { s: 3080, x: 1.8 }],
    pickups: [
      ['nitro', 470, -1.8], ['hammer', 930, 5.4], ['cell', 1130, -5.4], ['repair', 1420, 1.8], ['chain', 1780, 5.4],
      ['cell', 2080, 1.8], ['nitro', 2300, -1.8], ['repair', 2600, 5.4], ['cell', 2960, -5.4],
    ],
  },
  waves: [
    {
      from: 150, at: 240, title: 'They know', note: 'Two riders behind you', attackers: 1, crowd: 7,
      foes: [{ foe: RUNNER, from: 'behind', x: 1.8 }, { foe: RUNNER, from: 'behind', x: -5.4, after: 3 }],
    },
    {
      from: 640, at: 980, title: 'Road block', note: 'Two more, waiting ahead', attackers: 1, crowd: 8,
      foes: [{ foe: RUNNER, from: 'ahead' }, { foe: RUNNER, from: 'ahead', after: 0.4 }],
    },
    {
      from: 1120, at: 1640, title: 'Pile in', note: 'Three at once', attackers: 1, crowd: 7,
      foes: [{ foe: RUNNER, from: 'behind', x: -5.4 }, { foe: RUNNER, from: 'ahead' }, { foe: BRUISER, from: 'behind', x: 5.4, after: 3 }],
    },
    {
      from: 1840, at: 2340, title: 'Salt and Pepper', note: 'They used to ride with you', attackers: 2, crowd: 6,
      foes: [{ foe: SALT, from: 'behind', x: -5.4 }, { foe: PEPPER, from: 'behind', x: 5.4, after: 0.6 }, { foe: RUNNER, from: 'ahead', after: 7 }],
    },
  ],
}
