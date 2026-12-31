import { ATRIUM_LIGHT, buildAtrium } from './atrium'
import { cableBridge } from './bridges'
import { WARM_LAMP } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import { areaGates } from './toll-gates'

/** Area 1: the rich end of the road at sunset, with the tallest towers and a hall of shops. */
export const golden: Scenery = {
  moods: [{ s: 0, mood: 'golden' }],
  next: 'storm',
  lights: {
    street: [1, 0.68, 0.36],
    bridge: [1, 0.72, 0.4],
    strips: { day: [1, 0.46, 0.14], storm: [1, 0.62, 0.2], dark: [1, 0.46, 0.14], late: [1, 0.46, 0.14], turn: [0, 1] },
  },
  bridges: [cableBridge(WARM_LAMP)],
  hall: ATRIUM_LIGHT,
  city: {
    seed: 4711,
    districts: [
      { until: 900, chance: 0.4, low: -20, high: 60 }, { until: 1300, chance: 0.7, low: 0, high: 90 }, { until: 2200, chance: 0.95, low: 14, high: 130 },
      { until: 2900, chance: 0.3, low: -24, high: 40 }, { until: Infinity, chance: 0.75, low: 0, high: 110 },
    ],
    setback: 34,
    depth: 260,
    far: { count: 260, low: -14, high: 120 },
  },
  airships: [
    { s: 520, x: -150, h: 62, turn: 0.75, sign: 'boardHotel' },
    { s: 1280, x: 170, h: 88, turn: -0.9, sign: 'boardRadio' },
    { s: 2560, x: 130, h: 54, turn: -0.7, sign: 'boardTow' },
    { s: 3380, x: -140, h: 50, turn: 0.8, sign: 'boardNoodle' },
  ],
  furnish: (site) => {
    areaGates(site, 'tollHome', 'tollThunderhead')
    gantry(site, 95, [{ id: 'golden', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }])
    gantry(site, 1340, [{ id: 'atrium', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }])
    buildAtrium(site)
    gantry(site, 3180, [{ id: 'thunderhead', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }])
    billboards(site, [
      [330, -1, 'boardTool'], [780, 1, 'boardHotel'], [1160, 1, 'boardGravity'], [1960, -1, 'boardNoodle'], [2330, 1, 'boardTow'], [3020, -1, 'boardRadio'],
    ])
  },
}
