import { describe, expect, it } from 'vitest'
import { createFrame, frameAt, TRACK_END, TRACK_LENGTH, TRACK_START, type Vec3 } from './track'

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const between = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

describe('the road', () => {
  it('has square axes everywhere, with right pointing to the right', () => {
    const frame = createFrame()
    for (let s = TRACK_START; s < TRACK_END; s += 7) {
      const { forward, right, up } = frameAt(s, frame)
      expect(Math.abs(dot(forward, right))).toBeLessThan(0.01)
      expect(Math.abs(dot(forward, up))).toBeLessThan(0.01)
      expect(Math.abs(dot(right, right) - 1)).toBeLessThan(0.01)
      expect(up.y).toBeGreaterThan(0.9)
      // right = forward x up
      const crossX = forward.y * up.z - forward.z * up.y
      const crossZ = forward.x * up.y - forward.y * up.x
      expect(crossX * right.x + crossZ * right.z).toBeGreaterThan(0.9)
    }
  })

  it('measures true: one metre of s is close to one metre of road', () => {
    const a = createFrame()
    const b = createFrame()
    for (let s = 0; s < TRACK_LENGTH; s += 10) {
      expect(between(frameAt(s, a).position, frameAt(s + 10, b).position)).toBeCloseTo(10, 0)
    }
  })

  it('never crosses itself', () => {
    const points = Array.from({ length: (TRACK_END - TRACK_START) / 20 }, (_, i) =>
      ({ s: TRACK_START + i * 20, p: { ...frameAt(TRACK_START + i * 20, createFrame()).position } }))
    for (const a of points) {
      for (const b of points) {
        if (b.s - a.s > 300) expect(between(a.p, b.p)).toBeGreaterThan(120)
      }
    }
  })
})
