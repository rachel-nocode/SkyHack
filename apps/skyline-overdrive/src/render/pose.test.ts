import { describe, expect, it } from 'vitest'
import type { Side } from '../sim/rider'
import { RiderPose, type PoseInput } from './pose'
import type { JointId } from './skeleton'

const FRAME = 1 / 60
const RIDING: PoseInput = {
  speed: 55, lean: 0, steer: 0, boosting: false, braking: false, airborne: false, parked: 0,
  attack: null, weapon: 'pipe', staggered: false, guarding: 0, cheer: 0,
}

/** Plays inputs one frame at a time, and says how far the busiest of these joints went in a single frame, in metres. */
function biggestStep(pose: RiderPose, joints: readonly JointId[], frames: readonly Partial<PoseInput>[]): number {
  let biggest = 0
  for (const frame of frames) {
    const before = joints.map((id) => pose.joints[id].clone())
    pose.update({ ...RIDING, ...frame }, FRAME)
    joints.forEach((id, i) => { biggest = Math.max(biggest, pose.joints[id].distanceTo(before[i])) })
  }
  return biggest
}

const wait = (frames: number, input: Partial<PoseInput> = {}) => Array.from({ length: frames }, () => input)

/** A quick blow, cut short by whatever comes next. */
const blow = (kind: 'strike' | 'kick', side: Side, heavy = false): Partial<PoseInput>[] => (['windup', 'active', 'recover'] as const).flatMap((phase) =>
  Array.from({ length: 5 }, (_, i) => ({ attack: { kind, side, step: 0, phase, t: (i + 1) / 5, heavy } })))

describe('a rider in motion', () => {
  it('leans from one side to the other without a jump, however fast the blows come', () => {
    const blows = [
      ...blow('strike', 1), ...blow('strike', -1), ...blow('strike', 1, true), ...blow('strike', -1, true),
      ...blow('kick', -1), ...blow('kick', 1), ...blow('strike', -1),
    ]
    const pose = new RiderPose()
    biggestStep(pose, [], wait(60))
    expect(biggestStep(pose, ['pelvis', 'waist', 'neck', 'head'], [...blows, ...wait(60)])).toBeLessThan(0.2)
  })

  it('takes the foot off the road smoothly when the race starts', () => {
    const pose = new RiderPose()
    biggestStep(pose, [], wait(120, { parked: 1, speed: 0 }))
    expect(pose.joints.ankleL.y).toBeLessThan(0.2)
    expect(biggestStep(pose, ['ankleL', 'toeL', 'kneeL'], wait(60))).toBeLessThan(0.12)
    expect(pose.joints.ankleL.y).toBeGreaterThan(0.3)
  })

  it('rises into the salute', () => {
    const pose = new RiderPose()
    biggestStep(pose, [], wait(60))
    const salute = Array.from({ length: 40 }, (_, i) => ({ cheer: Math.min(1, i / 30) }))
    expect(biggestStep(pose, ['handR', 'head', 'elbowR'], salute)).toBeLessThan(0.15)
    expect(pose.joints.handR.y).toBeGreaterThan(pose.joints.head.y)
  })
})
