import * as THREE from 'three'
import { CAST } from '../src/render/cast'
import { QUALITY, type QualityId } from '../src/render/quality'
import { createGarage, Racer, type RideContext } from '../src/render/racer'
import { roadPoint } from '../src/render/ribbon'
import { loadSculptures } from '../src/render/sculptures'
import { Stage } from '../src/render/stage'
import { Show } from '../src/render/show'
import { Autopilot } from '../src/sim/autopilot'
import type { RaceEvent } from '../src/sim/events'
import { KICK, WEAPONS } from '../src/sim/moves'
import { NEUTRAL_INPUT, Race, type RaceInput } from '../src/sim/race'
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

interface Until {
  /** Stops after this many seconds, or sooner when one of the others happens. */
  seconds: number
  event?: RaceEvent['type']
  rider?: number
  s?: number
  /** Holds these controls instead of letting the autopilot ride. */
  input?: Partial<RaceInput>
}

const sculptures = await loadSculptures()
const garage = createGarage(sculptures, 0)
const placed: THREE.Group[] = []
let match: { race: Race; pilot: Autopilot; show: Show } | null = null

const inspector = {
  stage,
  /** Starts a race that plays itself, one fixed step at a time. */
  start({ seed = 7, skill = 0.8 }: { seed?: number; skill?: number } = {}) {
    const race = new Race(seed)
    const show = match?.show ?? new Show(stage, quality, sculptures, race)
    show.reset()
    match = { race, pilot: new Autopilot(skill, seed), show }
    show.camera.switchTo('grid', true)
  },
  /** Rides on without drawing until something happens. Returns what the race looks like then. */
  advance({ seconds, event, rider, s, input }: Until) {
    const { race, pilot, show } = match!
    const step = 1 / 60
    // Long hauls skip the picture until just before the spot, to save time.
    while (s !== undefined && race.player.s < s - 110 && race.phase !== 'finished') {
      race.step(step, pilot.drive(race, step))
      for (const happened of race.drainEvents()) {
        if (happened.type === 'knockout' || happened.type === 'wreck' || happened.type === 'respawn' || happened.type === 'go') show.handle(happened, race)
        if (happened.type === 'go') show.camera.switchTo('chase', true)
      }
    }
    let seen: RaceEvent | undefined
    let time = 0
    for (; time < seconds && !seen && !(s !== undefined && race.player.s >= s); time += step) {
      const controls = input ? { ...NEUTRAL_INPUT, ...input } : pilot.drive(race, step)
      race.step(step, controls)
      const events = race.drainEvents()
      for (const happened of events) {
        show.handle(happened, race)
        if (happened.type === 'go') show.camera.switchTo('chase', false)
      }
      if (event) seen = events.find((happened) => happened.type === event && (rider === undefined || ('rider' in happened && happened.rider === rider)))
      show.update(race, controls, step)
    }
    const { player } = race
    return { took: time, seen, time: race.time, s: player.s, x: player.x, h: player.h, v: player.v, state: player.state, place: race.place, health: player.health }
  },
  frame() {
    stage.render()
    return { ...stage.renderer.info.render }
  },
  get match() {
    return match
  },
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
  /** Takes away everyone placed by `ride`. */
  clear() {
    for (const group of placed.splice(0)) group.removeFromParent()
  },
  /** Puts one of the cast on the road, mid-ride, holding whatever pose the numbers describe. */
  ride({ who, s, x, rider = {}, attack, context = {}, settle = 40 }: RideShot) {
    const racer = new Racer(CAST[who], garage, 2048)
    const state = { ...createRider(who, 100, 'pipe'), s, x, v: 52, ...rider }
    if (attack) {
      const move = attack.kind === 'kick' ? KICK : WEAPONS[state.weapon].moves[attack.step % WEAPONS[state.weapon].moves.length]
      state.attack = { ...attack, move, touched: [] }
    }
    const around = { boosting: false, braking: false, steer: 0, guarding: false, cheer: 0, time: 0, pace: 1, ...context }
    // Run the pose for a moment so every spring comes to rest, walking the swing up to its time.
    for (let i = 0; i < settle; i += 1) {
      if (state.attack && attack) state.attack.time = (attack.time * (i + 1)) / settle
      around.time = i / 60
      racer.update(state, around, 1 / 60)
    }
    stage.world.scene.add(racer.group)
    placed.push(racer.group)
    return racer.pose.joints.neck.toArray()
  },
  THREE,
}

declare global {
  interface Window { inspector: typeof inspector }
}
window.inspector = inspector
