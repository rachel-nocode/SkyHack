import { ROAD_HALF_WIDTH, type Span } from '../../sim/track'
import { roadMatrix, roadPoint } from '../ribbon'
import type { BridgeStyle } from './bridges'
import { FOOT, type Mill } from './mill'
import { millPiece } from './mill-road'
import { MILL } from './paint'
import { FIRST_LAMP, LAMP_GAP } from './road-surfaces'

/** An old railway bridge: humps of riveted steel that the road runs through. */

const SIDE = ROAD_HALF_WIDTH + 1.7
/** Riders fly through here too, so nothing hangs lower than this. */
const CLEAR = 10.4
const PANEL = 10
/** Panels in one hump. */
const HUMP = 8

/** Height of the top girder, `i` panels from the start of the bridge. */
const crest = (i: number) => CLEAR + 5.6 * Math.sin(((i % HUMP) / HUMP) * Math.PI)

export const trussBridge: BridgeStyle = (site, { from, to }: Span) => {
  const panels = Math.round((to - from) / PANEL / HUMP) * HUMP
  const step = (to - from) / panels
  for (let hump = 0; hump < panels; hump += HUMP) {
    millPiece(site, (mill, m) => {
      const at = (i: number, x: number, h: number): [number, number, number] => {
        const { x: px, y, z } = roadPoint(from + i * step, x, h)
        return [px, y, z]
      }
      const beam = (a: ReturnType<typeof at>, b: ReturnType<typeof at>, wide: number) => mill.beam(a, b, wide)
      for (let i = hump; i < hump + HUMP; i += 1) {
        m.paint(MILL.oxide, 0.7, 0.35)
        for (const side of [-SIDE, SIDE]) {
          beam(at(i, side, crest(i)), at(i + 1, side, crest(i + 1)), 0.9)
          beam(at(i, side, -0.9), at(i + 1, side, -0.9), 0.8)
          beam(at(i, side, -0.9), at(i, side, crest(i)), i === hump ? 1 : 0.55)
          // The slanting ones lean towards the middle of the hump.
          const rising = i - hump < HUMP / 2
          beam(at(rising ? i : i + 1, side, -0.9), at(rising ? i + 1 : i, side, crest(rising ? i + 1 : i)), 0.55)
        }
        m.paint(MILL.iron, 0.7, 0.4)
        beam(at(i, -SIDE, crest(i)), at(i, SIDE, crest(i)), i === hump ? 1.1 : 0.7)
        beam(at(i, -SIDE, crest(i)), at(i + 1, SIDE, crest(i + 1)), 0.36)
        beam(at(i, SIDE, crest(i)), at(i + 1, -SIDE, crest(i + 1)), 0.36)
      }
      if (hump + HUMP === panels) {
        m.paint(MILL.oxide, 0.7, 0.35)
        for (const side of [-SIDE, SIDE]) beam(at(panels, side, -0.9), at(panels, side, CLEAR), 1)
        beam(at(panels, -SIDE, CLEAR), at(panels, SIDE, CLEAR), 1.1)
      }
    })
  }
  for (let hump = 0; hump <= panels; hump += HUMP) millPiece(site, (mill, m) => m.at(roadMatrix(from + hump * step, 0, 0, undefined, true), () => pier(mill)))
  // Lamps hang where the road surface thinks they do.
  millPiece(site, (mill, m) => {
    for (let s = FIRST_LAMP; s < to; s += LAMP_GAP) {
      if (s < from) continue
      m.at(roadMatrix(s, 0, 0), () => {
        m.paint(MILL.oxide, 0.7, 0.35)
        mill.beam([-SIDE, 9.9, 0], [SIDE, 9.9, 0], 0.7)
        m.paint(MILL.lamp, 0.4, 0, 8).mirror(() => m.move(5.6, 9.34, 0, () => m.box(2.4, 0.08, 0.5)))
      })
    }
  })
}

/** A tower of crossed girders that stands in the smoke, with a striped gate on top. */
function pier(mill: Mill): void {
  const { m } = mill
  m.paint(MILL.oxide, 0.7, 0.35)
  for (const z of [-3, 3]) {
    m.mirror(() => mill.beam([SIDE + 9, FOOT, z * 2.4], [SIDE, -2, z], 1.2))
    for (let y = -10; y > -60; y -= 14) {
      const out = (h: number) => SIDE + ((-2 - h) / (-2 - FOOT)) * 9
      mill.beam([-out(y), y, z * 1.3], [out(y), y, z * 1.3], 0.8)
      mill.beam([-out(y), y, z * 1.3], [out(y + 14), Math.min(y + 14, -2), z * 1.1], 0.6)
    }
  }
  const teeth = 14
  const wide = (SIDE * 2) / teeth
  for (let i = 0; i < teeth; i += 1) {
    m.paint(i % 2 ? MILL.hazard : MILL.iron, 0.6, 0.1).move((i + 0.5 - teeth / 2) * wide, CLEAR + 0.1, 0.75, () => m.box(wide, 1.1, 0.3))
  }
  m.paint(MILL.warning, 0.4, 0, 7)
  m.mirror(() => m.move(SIDE, CLEAR + 1.4, 0, () => m.ball(0.42, 8, 10)))
}
