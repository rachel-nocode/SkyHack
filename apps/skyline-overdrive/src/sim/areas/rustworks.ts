import { kicker } from '../courses'
import type { Area } from '../delivery'
import { ANVIL, BRUISER, HAULER, LINK, MAUL } from '../foes'
import { TRACK_START } from '../track'

/** The mill where the gang builds its trucks. Everything here is hot, heavy or on fire. */
export const RUSTWORKS: Area = {
  id: 'rustworks',
  name: 'Rustworks',
  drain: 0.021,
  tempo: 0.88,
  course: {
    length: 3900,
    takeOver: 130,
    stretches: [
      { id: 'rustworks', name: 'Rustworks', from: 0 }, { id: 'foundry', name: 'The Foundry', from: 1880 }, { id: 'rustworks', name: 'Rustworks', from: 2300 },
    ],
    bends: [
      { from: 200, to: 560, radius: 440 },
      { from: 740, to: 1120, radius: -420 },
      { from: 1300, to: 1560, radius: -520 },
      { from: 1640, to: 1820, radius: 420 },
      { from: 2360, to: 2700, radius: 410 },
      { from: 2880, to: 3300, radius: -430 },
    ],
    elevation: [
      [TRACK_START, 22], [0, 16], [500, 4], [900, 10], [1300, -2], [1800, -8], [2300, -8], [2700, 6], [3000, 14], [3400, 6], [3900, 8],
    ],
    gaps: [],
    halls: [{ from: 1900, to: 2240 }],
    bridges: [{ from: 1180, to: 1420 }],
    ramps: [kicker(660, -1.8), kicker(2780, 5.4)],
    pads: [{ s: 1160, x: 1.8 }, { s: 1860, x: -1.8 }, { s: 2320, x: 5.4 }, { s: 3360, x: -5.4 }],
    pickups: [
      ['chain', 460, 5.4], ['cell', 700, 5.4], ['repair', 980, -5.4], ['nitro', 1240, 1.8], ['cell', 1520, -1.8], ['nitro', 1760, 5.4],
      ['repair', 2060, -5.4], ['cell', 2280, 1.8], ['hammer', 2480, -1.8], ['nitro', 2700, -5.4], ['cell', 2940, 1.8], ['repair', 3160, 5.4], ['cell', 3420, -1.8],
    ],
  },
  waves: [
    {
      from: 150, at: 240, title: 'Shift change', note: 'Mauls charge. Swerve at the last second', attackers: 1, crowd: 6,
      foes: [{ foe: MAUL, from: 'ahead' }, { foe: LINK, from: 'behind', after: 1.5 }],
    },
    {
      from: 660, at: 1040, title: 'Hauler', note: 'Swing at the barrels to send them back', attackers: 1, crowd: 2,
      foes: [{ foe: HAULER, from: 'ahead', x: 0 }],
    },
    {
      from: 1280, at: 1720, title: 'Into the foundry', note: 'Do not stop', attackers: 2, crowd: 4,
      foes: [{ foe: LINK, from: 'behind', x: -5.4 }, { foe: MAUL, from: 'behind', x: 5.4, after: 1 }, { foe: BRUISER, from: 'ahead' }],
    },
    {
      from: 2200, at: 2480, title: 'Anvil', note: 'He builds the trucks. Make him hit the wall', attackers: 2, crowd: 2,
      foes: [{ foe: ANVIL, from: 'behind', x: 5.4 }, { foe: HAULER, from: 'ahead', x: 0, after: 1.5 }, { foe: BRUISER, from: 'behind', after: 9 }],
    },
  ],
}
