import * as THREE from 'three'
import { QUALITY, type QualityId } from '../src/render/quality'
import { roadPoint } from '../src/render/ribbon'
import { Stage } from '../src/render/stage'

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
  THREE,
}

declare global {
  interface Window { inspector: typeof inspector }
}
window.inspector = inspector
