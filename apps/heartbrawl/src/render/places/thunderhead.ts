import { cableBridge } from './bridges'
import { COOL_LAMP } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import { areaGates } from './toll-gates'

/** Area 2: down inside the storm, where the towers are only shapes and the bridge is out. */
export const thunderhead: Scenery = {
  moods: [{ s: 0, mood: 'storm' }],
  next: 'forge',
  lights: {
    street: [1, 0.68, 0.36],
    bridge: [0.42, 0.82, 1],
    strips: { day: [1, 0.62, 0.2], storm: [1, 0.62, 0.2], dark: [1, 0.62, 0.2], late: [1, 0.62, 0.2], turn: [0, 1] },
  },
  bridges: [cableBridge(COOL_LAMP)],
  city: {
    seed: 909,
    districts: [{ until: 1500, chance: 0.55, low: 0, high: 90 }, { until: 2500, chance: 0.25, low: 0, high: 60 }, { until: Infinity, chance: 0.6, low: 0, high: 90 }],
    setback: 34,
    depth: 200,
    far: { count: 90, low: -14, high: 90 },
  },
  airships: [],
  furnish: (site) => {
    areaGates(site, 'tollGolden', 'tollRustworks')
    gantry(site, 95, [{ id: 'thunderhead', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
    gantry(site, 1990, [{ id: 'bridgeOut', x: 0, width: 9.5 }], 1.1)
    gantry(site, 3420, [{ id: 'rustworks', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7)
    billboards(site, [[560, 1, 'boardNoodle'], [1240, -1, 'boardGravity'], [2080, 1, 'boardGravity'], [2900, -1, 'boardTow']])
  },
}
