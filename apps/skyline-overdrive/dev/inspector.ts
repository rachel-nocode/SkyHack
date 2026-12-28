import * as THREE from 'three'
import { CAST } from '../src/render/cast'
import { QUALITY, type QualityId } from '../src/render/quality'
import { createGarage, Racer, type RideContext } from '../src/render/racer'
import { roadPoint } from '../src/render/ribbon'
import { Stage } from '../src/render/stage'
import { KICK, WEAPONS } from '../src/sim/moves'
import { createRider, type AttackKind, type Rider, type Side } from '../src/sim/rider'

/**
 * Developer-only page for looking at the world from any spot. It is served by `npm run dev`
 * at /dev/ and is never part of the built game.
 */

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const params = new URLSearchParams(location.search)
const quality = QUALITY[(params.get('quality') as QualityId) ?? 'high']
const stage = new Stage(canvas, { ...quality, pixelRatio: Number(params.get('ratio') ?? 1) })
stage.resize(innerWidth, innerHeight)

export interface Shot {
  /** Where the camera stands on the road, and where it looks. */
  from: [s: number, x: number, h: number]
  to: [s: number, x: number, h: number]
  fov?: number
  time?: number
  rush?: number
}

interface RideShot {
  who: number
  s: number
  x: number
  rider?: Partial<Rider>
  attack?: { kind: AttackKind; side: Side; step: number; time: number }
  context?: Partial<RideContext>
  settle?: number
}

const garage = createGarage(1)

const inspector = {
  stage,
  look({ from, to, fov = 65, time = 0, rush = 0 }: Shot) {
    const { camera, world } = stage
    camera.fov = fov
    camera.updateProjectionMatrix()
    roadPoint(...from, camera.position)
    camera.up.set(0, 1, 0)
    camera.lookAt(roadPoint(...to))
    world.update(roadPoint(from[0] + 8, 0, 0), camera.position, from[0], time)
    void rush
    stage.render()
    return stage.renderer.info.render
  },
  /** Puts one of the cast on the road, mid-ride, holding whatever pose the numbers describe. */
  ride({ who, s, x, rider = {}, attack, context = {}, settle = 40 }: RideShot) {
    const racer = new Racer(CAST[who], garage, 1024)
    const state = { ...createRider(who, 100, 'pipe'), s, x, v: 52, ...rider }
    if (attack) {
      const move = attack.kind === 'kick' ? KICK : WEAPONS[state.weapon].moves[attack.step % WEAPONS[state.weapon].moves.length]
      state.attack = { ...attack, move, touched: [] }
    }
    const around = { boosting: false, braking: false, steer: 0, guarding: false, cheer: 0, time: 0, ...context }
    // Run the pose for a moment so every spring comes to rest, walking the swing up to its time.
    for (let i = 0; i < settle; i += 1) {
      if (state.attack && attack) state.attack.time = (attack.time * (i + 1)) / settle
      around.time = i / 60
      racer.update(state, around, 1 / 60)
    }
    stage.world.scene.add(racer.group)
    return racer.pose.joints.neck.toArray()
  },
  THREE,
}

declare global {
  interface Window { inspector: typeof inspector }
}
window.inspector = inspector
