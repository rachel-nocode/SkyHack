import { brokenBridge, kicker } from '../courses'
import type { Area } from '../delivery'
import { BRUISER, CRUSHER, FLARE, FUSE } from '../foes'
import { TRACK_START } from '../track'

const bridge = brokenBridge(2180)

/** Down into the storm, where the bridge is out and the first car is waiting. */
export const THUNDERHEAD: Area = {
  id: 'thunderhead',
  name: 'Thunderhead',
  drain: 0.0195,
  tempo: 0.94,
  course: {
    length: 3750,
    takeOver: 130,
    stretches: [{ id: 'thunderhead', name: 'Thunderhead', from: 0 }],
    bends: [
      { from: 180, to: 520, radius: -460 },
      { from: 700, to: 1080, radius: 430 },
      { from: 1260, to: 1640, radius: -440 },
      { from: 1780, to: 1960, radius: 520 },
      { from: 2420, to: 2800, radius: 420 },
      { from: 2960, to: 3320, radius: -460 },
    ],
    elevation: [
      [TRACK_START, 16], [0, 8], [350, -14], [800, -20], [1200, -8], [1600, -22], [2060, -16], [2200, -15], [2320, -17], [2700, -30], [3100, -18], [3750, -6],
    ],
    gaps: [bridge.gap],
    halls: [],
    bridges: [{ from: 1660, to: 1960 }],
    ramps: [kicker(1120, -5.4), bridge.ramp, kicker(2860, 5.4)],
    pads: [{ s: 620, x: 1.8 }, { s: 1700, x: -1.8 }, ...bridge.pads, { s: 3260, x: -1.8 }],
    pickups: [
      ['hammer', 440, -5.4], ['cell', 640, 5.4], ['nitro', 930, 1.8], ['repair', 1180, -1.8], ['cell', 1480, -5.4], ['nitro', 1760, 5.4],
      ['repair', 2320, -1.8], ['cell', 2560, 5.4], ['chain', 2780, -5.4], ['nitro', 2960, 1.8], ['cell', 3180, -1.8],
    ],
  },
  waves: [
    {
      from: 150, at: 240, title: 'Watch the road', note: 'Fuses drop mines. Ride round them', attackers: 1, crowd: 6,
      foes: [{ foe: FUSE, from: 'ahead' }, { foe: BRUISER, from: 'behind', after: 2 }],
    },
    {
      from: 620, at: 1040, title: 'Crusher', note: 'When its lights flash, brake or boost', attackers: 1, crowd: 3,
      foes: [{ foe: CRUSHER, from: 'behind', x: 5.4 }],
    },
    {
      from: 1180, at: 1620, title: 'Before the bridge', note: 'Get them to hit each other', attackers: 1, crowd: 5,
      foes: [{ foe: FUSE, from: 'ahead' }, { foe: BRUISER, from: 'behind', x: -5.4 }, { foe: BRUISER, from: 'behind', x: 5.4, after: 2.5 }],
    },
    {
      from: 2300, at: 2420, title: 'Flare', note: 'She rides fast and leaves a mess', attackers: 2, crowd: 4,
      foes: [{ foe: FLARE, from: 'ahead' }, { foe: CRUSHER, from: 'behind', x: -5.4, after: 3 }, { foe: BRUISER, from: 'behind', after: 9 }],
    },
  ],
}
