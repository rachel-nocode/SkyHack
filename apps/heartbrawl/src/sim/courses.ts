import { ROAD_HALF_WIDTH, LANES, Track, TRACK_START, type Course, type Pad, type Ramp, type Span } from './track'

/** A row of boost pads right across the road. */
export const everyLane = (s: number): Pad[] => LANES.map((x) => ({ s, x }))

/** A kicker in one lane. */
export const kicker = (from: number, x: number): Ramp => ({ from, length: 13, x, halfWidth: 1.8, height: 2.1 })

/** A bridge with its middle missing. The pads and the ramp in front reach right across, so everyone makes the jump. */
export function brokenBridge(at: number): { gap: Span; ramp: Ramp; pads: Pad[] } {
  return {
    gap: { from: at, to: at + 62 },
    ramp: { from: at - 18, length: 18, x: 0, halfWidth: ROAD_HALF_WIDTH + 1, height: 3.1 },
    pads: [...everyLane(at - 84), ...everyLane(at - 40)],
  }
}

const drop = brokenBridge(2690)

/** The quick race: about 80 seconds from sunset, through a storm, into the night. */
export const SKYLINE: Course = {
  length: 4600,
  stretches: [
    { id: 'golden', name: 'Golden Mile', from: 0 },
    { id: 'atrium', name: 'The Atrium', from: 1300 },
    { id: 'thunderhead', name: 'Thunderhead', from: 1950 },
    { id: 'afterdark', name: 'Afterdark', from: 3050 },
  ],
  bends: [
    { from: 260, to: 640, radius: 520 },
    { from: 900, to: 1300, radius: -380 },
    { from: 1330, to: 1420, radius: 420 },
    { from: 1590, to: 1700, radius: 460 },
    { from: 1980, to: 2350, radius: 450 },
    { from: 2400, to: 2600, radius: -500 },
    { from: 2860, to: 3300, radius: -420 },
    { from: 3400, to: 3560, radius: 480 },
    { from: 3850, to: 4250, radius: 360 },
  ],
  // The dive at 2 km drops the road into the storm cloud.
  elevation: [
    [TRACK_START, 0], [0, 0], [300, 2], [650, 16], [900, 14], [1300, -2], [1500, 2], [1700, 6],
    [1950, 10], [2200, -18], [2450, -46], [2700, -52], [2800, -52], [3000, -38], [3200, -8],
    [3400, 14], [3700, 22], [3900, 20], [4300, 6], [4600, 4],
  ],
  gaps: [drop.gap],
  halls: [{ from: 1430, to: 1570 }],
  bridges: [{ from: 640, to: 900 }, { from: 3560, to: 3840 }],
  ramps: [
    kicker(760, 5.4), kicker(1716, -1.8), drop.ramp, kicker(3480, 1.8), kicker(4130, -5.4),
  ],
  pads: [
    { s: 420, x: 1.8 }, { s: 1010, x: -5.4 }, { s: 1640, x: 5.4 }, { s: 2130, x: -1.8 },
    ...drop.pads,
    { s: 3330, x: -5.4 }, { s: 3930, x: 1.8 },
    ...everyLane(4340),
  ],
  pickups: [
    ['nitro', 350, -1.8], ['hammer', 610, -5.4], ['repair', 870, 1.8], ['chain', 1180, 5.4],
    ['nitro', 1390, -1.8], ['hammer', 1610, 1.8], ['repair', 1900, -5.4], ['nitro', 2160, 1.8],
    ['chain', 2420, -1.8], ['repair', 2860, 1.8], ['hammer', 3140, -5.4], ['nitro', 3400, -1.8],
    ['chain', 3620, 5.4], ['repair', 3780, -1.8], ['hammer', 4020, 1.8], ['nitro', 4240, -1.8],
  ],
}

const tracks = new Map<Course, Track>()

/** Laying out a road takes a moment, so each course is only ever laid out once. */
export function trackFor(course: Course): Track {
  let track = tracks.get(course)
  if (!track) {
    track = new Track(course)
    tracks.set(course, track)
  }
  return track
}
