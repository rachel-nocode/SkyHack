import { describe, expect, it } from 'vitest'
import { AREAS } from './areas'
import { SKYLINE, trackFor } from './courses'
import { createFrame, TRACK_START, type Vec3 } from './track'

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const between = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const roads = [{ name: 'the quick race', course: SKYLINE }, ...AREAS]

describe.each(roads)('the road of $name', ({ course }) => {
  const track = trackFor(course)

  it('has square axes everywhere, with right pointing to the right', () => {
    const frame = createFrame()
    for (let s = TRACK_START; s < track.end; s += 7) {
      const { forward, right, up } = track.frameAt(s, frame)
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
    for (let s = 0; s < course.length; s += 10) {
      expect(between(track.frameAt(s, a).position, track.frameAt(s + 10, b).position)).toBeCloseTo(10, 0)
    }
  })

  it('never crosses itself', () => {
    const points = Array.from({ length: (track.end - TRACK_START) / 20 }, (_, i) =>
      ({ s: TRACK_START + i * 20, p: { ...track.frameAt(TRACK_START + i * 20, createFrame()).position } }))
    for (const a of points) {
      for (const b of points) {
        if (b.s - a.s > 300) expect(between(a.p, b.p)).toBeGreaterThan(120)
      }
    }
  })

  it('is paved up to the finish, and up to the floor of any building it ends in', () => {
    expect(track.paved).toBeGreaterThan(course.length)
    if (course.paved) expect(Math.abs(course.halls[0].from - course.paved)).toBeLessThan(3)
  })

  it('keeps bends, halls, bridges and gaps out of each other’s way', () => {
    const inOrder = (spans: ReadonlyArray<{ from: number; to: number }>) =>
      spans.every(({ from, to }, i) => from < to && (i === 0 || from >= spans[i - 1].to))
    const { bends, halls, bridges, gaps } = course
    expect(inOrder(bends)).toBe(true)
    expect(inOrder([...halls, ...bridges, ...gaps].sort((a, b) => a.from - b.from))).toBe(true)
  })
})
