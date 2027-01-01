import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { roadMatrix } from './ribbon'
import { createBikeTumble, standTumble } from './tumble'

const S = 300
const SPEED = 60
const ahead = new THREE.Vector3(0, 0, -1).transformDirection(roadMatrix(S, 0, 0))

/** A bike that flies straight ahead, this many metres above the road. */
function thrown(height: number) {
  const bike = createBikeTumble()
  standTumble(bike, roadMatrix(S, 0, height))
  const from = bike.middle(new THREE.Vector3())
  bike.launch(S, ahead.clone().multiplyScalar(SPEED), new THREE.Vector3(), false)
  return { bike, from }
}

describe('a falling bike', () => {
  it('moves in every picture, however slowly time runs', () => {
    const { bike } = thrown(0)
    // A tenth of the usual time goes by, 60 times a second.
    const dt = 1 / 600
    const last = bike.middle(new THREE.Vector3())
    const now = new THREE.Vector3()
    const moves = Array.from({ length: 240 }, () => {
      bike.step(dt, () => {})
      const move = bike.middle(now).distanceTo(last)
      last.copy(now)
      return move
    })
    moves.slice(1).forEach((move, i) => expect(move / moves[i]).toBeCloseTo(1, 1))
  })

  it('is just as far after the same time, in big steps and in tiny ones', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144, 1 / 600]) {
      const { bike, from } = thrown(3)
      for (let i = 0; i < Math.round(0.2 / dt); i += 1) bike.step(dt, () => {})
      expect(bike.middle(new THREE.Vector3()).sub(from).dot(ahead)).toBeCloseTo(SPEED * 0.2, 0)
    }
  })

  it('hits the road where it can be seen', () => {
    const { bike } = thrown(1)
    const dt = 1 / 600
    let hits = 0
    for (let i = 0; i < 600; i += 1) {
      bike.step(dt, ({ at }) => {
        hits += 1
        expect(Math.min(...bike.points.map((point) => point.distanceTo(at)))).toBeLessThan(SPEED * dt * 1.5)
      })
    }
    expect(hits).toBeGreaterThan(0)
  })
})
