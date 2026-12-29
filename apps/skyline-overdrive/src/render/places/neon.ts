import { cableBridge } from './bridges'
import { COOL_LAMP } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import { areaGates } from './toll-gates'

/** Area 4: narrow streets at midnight, signs on every wall, and a wet road that shows all of it twice. */
export const neon: Scenery = {
  moods: [{ s: 0, mood: 'night' }],
  lights: {
    street: [1, 0.42, 0.72],
    bridge: [0.42, 0.82, 1],
    strips: { day: [1, 0.14, 0.5], storm: [1, 0.14, 0.5], dark: [1, 0.12, 0.52], late: [0.1, 0.66, 1], turn: [1800, 2300] },
  },
  bridges: [cableBridge(COOL_LAMP)],
  city: {
    seed: 80,
    districts: [{ until: 1780, chance: 1, low: 30, high: 120 }, { until: 1960, chance: 0.2, low: 0, high: 40 }, { until: Infinity, chance: 1, low: 30, high: 140 }],
    setback: 26,
    depth: 90,
    far: { count: 220, low: -14, high: 130 },
  },
  airships: [
    { s: 900, x: -60, h: 70, turn: 0.4, sign: 'boardRadio' },
    { s: 1880, x: 110, h: 58, turn: -0.7, sign: 'boardNoodle' },
    { s: 3300, x: -90, h: 66, turn: 0.6, sign: 'boardHotel' },
  ],
  furnish: (site) => {
    areaGates(site, 'tollRustworks', 'tollDawn')
    gantry(site, 95, [{ id: 'neon', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
    gantry(site, 3700, [{ id: 'dawn', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7)
    billboards(site, [
      [240, -1, 'boardRadio'], [560, 1, 'boardNoodle'], [980, -1, 'boardHotel'], [1380, 1, 'boardRadio'], [1880, -1, 'boardTool'], [2320, 1, 'boardNoodle'],
      [2800, -1, 'boardHotel'], [3320, 1, 'boardGravity'],
    ])
  },
}
