import { SKYLINE } from '../../sim/courses'
import { ATRIUM_LIGHT, buildAtrium } from './atrium'
import { cableBridge } from './bridges'
import { COOL_LAMP, WARM_LAMP } from './paint'
import { finishLine } from './road'
import type { Scenery } from './scenery'
import { billboards, gantry, gate } from './signposts'

/** The quick race: sunset, a storm and the night, all along one road. */
export const skyline: Scenery = {
  moods: [
    { s: 0, mood: 'golden' }, { s: 1980, mood: 'golden' }, { s: 2330, mood: 'storm' }, { s: 2960, mood: 'storm' }, { s: 3240, mood: 'night' },
  ],
  lights: {
    street: [1, 0.68, 0.36],
    bridge: [0.42, 0.82, 1],
    strips: { day: [1, 0.46, 0.14], storm: [1, 0.62, 0.2], dark: [0.1, 0.66, 1], late: [1, 0.14, 0.4], turn: [3700, 4300] },
  },
  bridges: [cableBridge(WARM_LAMP), cableBridge(COOL_LAMP)],
  hall: ATRIUM_LIGHT,
  // Open views at sunset, a forest of glass around the atrium, bright canyons at night.
  city: {
    seed: 20260,
    districts: [
      { until: 1150, chance: 0.34, low: -22, high: 46 }, { until: 1950, chance: 0.95, low: 10, high: 120 }, { until: 3050, chance: 0.5, low: 0, high: 90 },
      { until: 4300, chance: 0.85, low: -6, high: 105 }, { until: Infinity, chance: 0.5, low: -20, high: 50 },
    ],
    setback: 34,
    depth: 280,
    far: { count: 260, low: -14, high: 120 },
  },
  airships: [
    { s: 640, x: -150, h: 62, turn: 0.75, sign: 'boardHotel' },
    { s: 1330, x: 170, h: 88, turn: -0.9, sign: 'boardRadio' },
    { s: 3620, x: 120, h: 58, turn: -0.7, sign: 'boardTow' },
    { s: 4420, x: -130, h: 46, turn: 0.8, sign: 'boardNoodle' },
  ],
  furnish: (site) => {
    gate(site, 14, 'start')
    gantry(site, 95, [{ id: 'golden', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }])
    gantry(site, 1120, [{ id: 'atrium', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }])
    buildAtrium(site)
    gantry(site, 1880, [{ id: 'thunderhead', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }])
    gantry(site, 2120, [{ id: 'storm', x: 0, width: 9.5 }], 0.8)
    gantry(site, 2470, [{ id: 'bridgeOut', x: 0, width: 9.5 }], 1.1)
    gantry(site, 3030, [{ id: 'afterdark', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7)
    billboards(site, [
      [330, -1, 'boardTool'], [1010, 1, 'boardHotel'], [1780, -1, 'boardTow'], [2250, 1, 'boardNoodle'],
      [2585, 1, 'boardGravity'], [3420, -1, 'boardRadio'], [3960, 1, 'boardTool'], [4270, -1, 'boardGravity'],
    ])
    gate(site, SKYLINE.length, 'finish')
    finishLine(site, SKYLINE.length)
  },
}
