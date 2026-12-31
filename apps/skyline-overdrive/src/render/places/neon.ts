import { bowBridge } from './bridges'
import { hologram } from './hologram'
import type { NeonHue } from './neon-tubes'
import type { Scenery } from './scenery'
import { gantry } from './signposts'
import { buildStreets, lanterns, lightTunnel, skyBridge, steam } from './street'
import { areaGates } from './toll-gates'

/** Corridors over the road: where, how high, and in which colour. */
const BRIDGES: ReadonlyArray<readonly [s: number, low: number, hue: NeonHue]> = [
  [180, 19, 'cyan'], [660, 24, 'pink'], [700, 14, 'amber'], [1320, 17, 'mint'], [1500, 28, 'violet'], [1560, 14, 'pink'],
  [2060, 18, 'cyan'], [2260, 26, 'amber'], [2840, 15, 'violet'], [2900, 30, 'cyan'], [3480, 20, 'pink'], [3560, 13, 'cyan'], [3820, 22, 'mint'],
]

/** Area 4: narrow streets at midnight, signs on every wall, and a wet road that shows all of it twice. */
export const neon: Scenery = {
  moods: [{ s: 0, mood: 'neon' }],
  next: 'early',
  lights: {
    street: [1, 0.42, 0.72],
    bridge: [0.42, 0.82, 1],
    strips: { day: [1, 0.14, 0.5], storm: [1, 0.14, 0.5], dark: [1, 0.12, 0.52], late: [0.1, 0.66, 1], turn: [1800, 2300] },
  },
  bridges: [bowBridge('cyan')],
  city: {
    seed: 80,
    districts: [{ until: 1780, chance: 0.7, low: 40, high: 130 }, { until: 1960, chance: 0.2, low: 0, high: 40 }, { until: Infinity, chance: 0.7, low: 40, high: 150 }],
    setback: 46,
    depth: 110,
    far: { count: 160, low: -14, high: 140 },
  },
  airships: [
    { s: 900, x: -60, h: 70, turn: 0.4, sign: 'boardRadio' },
    { s: 2010, x: 120, h: 30, turn: -0.7, sign: 'boardNoodle' },
    { s: 3300, x: -90, h: 66, turn: 0.6, sign: 'boardHotel' },
  ],
  furnish: (site) => {
    areaGates(site, 'tollRustworks', 'tollDawn')
    gantry(site, 95, [{ id: 'neon', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
    gantry(site, 3700, [{ id: 'dawn', x: 1.8, width: 9 }, { id: 'route', x: -5.2, width: 2.5 }], 0.7)
    buildStreets(site, { seed: 2049, spans: [{ from: -176, to: 1770 }, { from: 1972, to: 4740 }] })
    for (const [s, low, hue] of BRIDGES) skyBridge(site, s, low, hue)
    lightTunnel(site, 1000, 1240, ['pink', 'violet', 'cyan'])
    lightTunnel(site, 2440, 2720, ['cyan', 'mint', 'amber', 'pink'])
    steam(site, -120, 1760)
    steam(site, 2010, 4500)
    hologram(site, 1912, 47, 88)
    lanterns(site, 260, 560, ['red', 'pink'])
    lanterns(site, 3060, 3380, ['amber', 'red', 'violet'])
  },
}
