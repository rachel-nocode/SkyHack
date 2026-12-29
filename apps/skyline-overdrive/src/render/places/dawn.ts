import { roadPoint } from '../ribbon'
import { bowBridge, cableBridge } from './bridges'
import { buildHospital, HOSPITAL_LIGHT } from './hospital'
import { raiseMountains, type Peak } from './mountains'
import { COOL_LAMP, WARM_LAMP, WHITE } from './paint'
import type { Scenery } from './scenery'
import { billboards, gantry } from './signposts'
import { suspensionBridge } from './suspension'
import { areaGates } from './toll-gates'

const PEAKS: readonly Peak[] = [
  { s: 1250, x: -210, radius: 190, height: 130 }, { s: 1330, x: 260, radius: 230, height: 190 }, { s: 1000, x: 620, radius: 420, height: 300 }, { s: 900, x: -760, radius: 460, height: 260 },
  { s: 1900, x: 560, radius: 430, height: 340 }, { s: 2050, x: -330, radius: 270, height: 200 }, { s: 2640, x: 190, radius: 165, height: 120 }, { s: 2700, x: -420, radius: 330, height: 270 },
  { s: 3250, x: 380, radius: 280, height: 240 }, { s: 3480, x: -520, radius: 380, height: 330 }, { s: 3900, x: 230, radius: 170, height: 110 },
  { s: 4350, x: -640, radius: 440, height: 380 }, { s: 4500, x: 780, radius: 420, height: 230 }, { s: 5900, x: -560, radius: 520, height: 460 }, { s: 6300, x: 620, radius: 460, height: 250 },
]

/** Area 5: out over the open clouds, with the hospital at the far end of the longest bridge and the sun coming up. */
export const dawn: Scenery = {
  moods: [{ s: 0, mood: 'early' }, { s: 1500, mood: 'early' }, { s: 3500, mood: 'dawn' }],
  lights: {
    street: [0.72, 0.84, 1],
    bridge: [1, 0.8, 0.52],
    strips: { day: [1, 0.66, 0.3], storm: [1, 0.66, 0.3], dark: [0.24, 0.62, 1], late: [1, 0.6, 0.34], turn: [1800, 3200] },
  },
  hall: HOSPITAL_LIGHT,
  bridges: [cableBridge(COOL_LAMP), bowBridge('amber', WARM_LAMP), cableBridge(WARM_LAMP), suspensionBridge],
  city: {
    seed: 612,
    reserved: PEAKS,
    districts: [{ until: 700, chance: 0.4, low: -10, high: 60 }, { until: Infinity, chance: 0, low: 0, high: 0 }],
    setback: 44,
    depth: 200,
    far: { count: 0, low: 0, high: 0 },
  },
  airships: [
    { s: 1700, x: -170, h: 70, turn: 0.75, sign: 'boardGravity' },
    { s: 3500, x: 190, h: 80, turn: -0.8, sign: 'boardHotel' },
  ],
  furnish: (site) => {
    areaGates(site, 'tollNeon', 'hospital', WHITE)
    gantry(site, 95, [{ id: 'dawn', x: -2.6, width: 9 }, { id: 'route', x: 5.4, width: 2.5 }], 0.7)
    gantry(site, 3780, [{ id: 'bridgeOut', x: 0, width: 9.5 }], 1.1)
    billboards(site, [[640, 1, 'boardTow']])
    raiseMountains(site, PEAKS)
    buildHospital(site)
    for (const [s, x, h, count] of [[1500, -90, 30, 14], [3350, -70, 26, 18], [3980, 75, 34, 22], [4420, -64, 26, 26], [4800, 70, 30, 24]] as const) site.birds.flock(roadPoint(s, x, h), count)
  },
}
