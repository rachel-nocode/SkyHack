import { cableBridge } from './bridges'
import { COOL_LAMP, WARM_LAMP } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import { areaGates } from './toll-gates'

/** Area 5: out over the open clouds, with the hospital at the far end of the longest bridge and the sun coming up. */
export const dawn: Scenery = {
  moods: [{ s: 0, mood: 'night' }, { s: 1300, mood: 'night' }, { s: 3600, mood: 'golden' }],
  lights: {
    street: [0.72, 0.84, 1],
    bridge: [1, 0.8, 0.52],
    strips: { day: [1, 0.66, 0.3], storm: [1, 0.66, 0.3], dark: [0.24, 0.62, 1], late: [1, 0.6, 0.34], turn: [1800, 3200] },
  },
  bridges: [cableBridge(COOL_LAMP), cableBridge(COOL_LAMP), cableBridge(WARM_LAMP), cableBridge(WARM_LAMP)],
  city: {
    seed: 612,
    districts: [{ until: 1100, chance: 0.5, low: -20, high: 60 }, { until: Infinity, chance: 0.14, low: -24, high: 20 }],
    setback: 44,
    depth: 300,
    far: { count: 170, low: -14, high: 80 },
  },
  airships: [
    { s: 1700, x: -170, h: 70, turn: 0.75, sign: 'boardGravity' },
    { s: 3500, x: 190, h: 80, turn: -0.8, sign: 'boardHotel' },
  ],
  furnish: (site) => {
    areaGates(site, 'tollNeon', 'hospital')
    gantry(site, 95, [{ id: 'dawn', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
    gantry(site, 3780, [{ id: 'bridgeOut', x: 0, width: 9.5 }], 1.1)
    billboards(site, [[640, 1, 'boardTow'], [2380, -1, 'boardGravity']])
  },
}
