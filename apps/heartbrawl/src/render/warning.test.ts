import { describe, expect, it } from 'vitest'
import { FlashCounter } from '../../dev/flashes'
import { SWIPE } from '../sim/moves'
import type { Attack } from '../sim/rider'
import { Warning } from './warning'

const STEP = 1 / 64

/** What is shown while somebody swings again and again, quicker than anyone in the game and without ever resting. */
function watch(tell: number, swings: number): { attack: Attack; lights: number; road: number }[] {
  const warning = new Warning()
  const move = { ...SWIPE, windup: tell, active: 0.3, recover: 0 }
  return Array.from({ length: swings }, () => {
    const length = Math.round((tell + move.active) / STEP)
    return Array.from({ length }, (_, i) => {
      const attack: Attack = { kind: 'ram', side: 1, move, step: 0, time: i * STEP, touched: [] }
      warning.update(attack, STEP)
      return { attack, lights: warning.lights, road: warning.road }
    })
  }).flat()
}

describe('the warning before a car or a truck swings', () => {
  it.each([0.45, 0.62, 0.85])('never flashes more than three times in a second, with %s seconds of warning', (tell) => {
    const seen = watch(tell, 8)
    for (const light of ['lights', 'road'] as const) {
      const counter = new FlashCounter()
      expect(Math.max(...seen.map((now, i) => counter.see(now[light] * 0.7, i * STEP)))).toBeLessThanOrEqual(3)
    }
  })

  it('reddens the road at once, and more and more until the swing', () => {
    const before = watch(0.62, 1).filter(({ attack }) => attack.time < attack.move.windup)
    before.slice(1).forEach(({ road }, i) => expect(road).toBeGreaterThan(before[i].road))
    expect(before.find(({ attack }) => attack.time >= 0.1)!.road).toBeGreaterThan(0.3)
    expect(before.at(-1)!.road).toBeGreaterThan(0.8)
  })

  it('lets go of the road once the swing is over', () => {
    const warning = new Warning()
    warning.road = 1
    for (let i = 0; i < 64; i += 1) warning.update(null, STEP)
    expect(warning.road).toBeLessThan(0.02)
  })
})
