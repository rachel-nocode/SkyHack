import { brokenBridge, kicker } from '../courses'
import { AT_THE_GATE, type Area } from '../delivery'
import { BRUISER, MAUL, RAZOR, TOLLKEEPER } from '../foes'
import { TRACK_START } from '../track'

const bridge = brokenBridge(4020)

/** The long bridge to the hospital, with the sun coming up and the boss right behind. */
export const DAWN: Area = {
  id: 'dawn',
  name: 'First Light',
  drain: 0.0175,
  tempo: 0.82,
  arrival: { speed: 54, brake: 11 },
  course: {
    length: 4850,
    paved: 5338,
    stretches: [{ id: 'dawn', name: 'First Light', from: 0 }],
    bends: [
      { from: 220, to: 620, radius: 520 },
      { from: 820, to: 1160, radius: -500 },
      { from: 1420, to: 1860, radius: -560 },
      { from: 2060, to: 2520, radius: 520 },
      { from: 2760, to: 3160, radius: 600 },
      { from: 3300, to: 3720, radius: -540 },
      { from: 4220, to: 4500, radius: 640 },
    ],
    elevation: [
      [TRACK_START, 8], [0, 6], [500, 2], [1000, 8], [1600, 18], [2200, 10], [2800, 22], [3300, 12], [3800, 20], [4000, 22], [4160, 20], [4550, 30], [4850, 32],
    ],
    gaps: [bridge.gap],
    halls: [{ from: 5340, to: 5430 }],
    bridges: [{ from: 1180, to: 1420 }, { from: 2540, to: 2760 }, { from: 3740, to: 3960 }, { from: 4110, to: 4760 }],
    ramps: [kicker(700, -5.4), bridge.ramp],
    pads: [{ s: 1200, x: 1.8 }, { s: 2000, x: -1.8 }, { s: 2700, x: 5.4 }, { s: 3300, x: -5.4 }, ...bridge.pads],
    pickups: [
      ['hammer', 420, 5.4], ['cell', 640, -1.8], ['repair', 900, 5.4], ['nitro', 1120, -5.4], ['cell', 1380, 1.8], ['nitro', 1640, 5.4], ['repair', 1880, -5.4],
      ['cell', 2140, -1.8], ['nitro', 2380, 5.4], ['repair', 2620, 1.8], ['cell', 2860, -5.4], ['nitro', 3080, 1.8], ['repair', 3260, 5.4], ['cell', 3520, -1.8],
      ['nitro', 3700, -5.4], ['cell', 3840, 5.4], ['cell', 4300, -1.8],
    ],
  },
  waves: [
    {
      ...AT_THE_GATE, note: 'One last stretch of road', attackers: 2, crowd: 5,
      foes: [{ foe: RAZOR, from: 'behind', x: 1.8 }, { foe: MAUL, from: 'ahead' }, { foe: BRUISER, from: 'behind', x: -5.4, after: 4 }],
    },
    {
      from: 640, at: 1200, title: 'The Tollkeeper', note: 'Smash the four glowing tanks', attackers: 1, crowd: 0,
      foes: [{ foe: TOLLKEEPER, from: 'behind', x: 4.6 }],
      backup: [{ foe: BRUISER, from: 'behind', after: 2 }, { foe: BRUISER, from: 'behind', after: 6 }],
    },
  ],
}
