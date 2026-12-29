import { WARM_LAMP } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import { areaGates } from './toll-gates'

/** Area 3: the steel mill. Chimneys, pipes and fire, and a foundry the road runs straight through. */
export const rustworks: Scenery = {
  moods: [{ s: 0, mood: 'storm' }],
  lights: {
    street: [1, 0.5, 0.18],
    cables: [1, 0.5, 0.18],
    cablePaint: [WARM_LAMP],
    strips: { day: [1, 0.2, 0.05], storm: [1, 0.24, 0.06], dark: [1, 0.24, 0.06], late: [1, 0.24, 0.06], turn: [0, 1] },
  },
  city: {
    seed: 1887,
    districts: [{ until: Infinity, chance: 0.3, low: 0, high: 60 }],
    setback: 40,
    depth: 260,
    far: { count: 120, low: -14, high: 90 },
  },
  airships: [],
  furnish: (site) => {
    areaGates(site, 'tollThunderhead', 'tollNeon')
    gantry(site, 95, [{ id: 'rustworks', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
    gantry(site, 1600, [{ id: 'hotMetal', x: 0, width: 9.5 }], 1)
    gantry(site, 3560, [{ id: 'neon', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7)
    billboards(site, [[420, -1, 'boardTool'], [1240, 1, 'boardTow'], [2820, -1, 'boardTool']])
  },
}
