import * as THREE from 'three'
import { clamp, clamp01, lerp, smoothstep, TAU } from '../../sim/math'
import { createFrame } from '../../sim/track'
import { CLOUD_TOP, withAir } from '../atmosphere'
import { roadMatrix } from '../ribbon'
import type { Reserved } from './city'
import type { Site } from './site'

/** Snowy peaks that stand up out of the clouds. */

/** `radius` is how wide it is where it goes under, and `height` how far it rises over the clouds. */
export interface Peak extends Reserved {
  height: number
}

/** The slopes carry on this far below the clouds. */
const FOOT = 46
/** Metres that every slope stays away from the road. */
const CLEARANCE = 24
/** Metres between two corners at the foot of a slope, and how many there may be all the way round. */
const GRAIN = 9
const SPOKES = [72, 150] as const

/** One roll of the dice for every corner of a grid. */
function dice(x: number, z: number): number {
  const mixed = Math.imul(Math.imul(x, 374761393) ^ Math.imul(z, 668265263), 1274126177)
  return (((mixed ^ (mixed >>> 15)) >>> 0) % 65536) / 65536
}

function noise(x: number, z: number): number {
  const [ix, iz] = [Math.floor(x), Math.floor(z)]
  const [tx, tz] = [smoothstep(0, 1, x - ix), smoothstep(0, 1, z - iz)]
  return lerp(lerp(dice(ix, iz), dice(ix + 1, iz), tx), lerp(dice(ix, iz + 1), dice(ix + 1, iz + 1), tx), tz)
}

/** Sharp crests between smooth flanks, with smaller ones on their sides. From 0 to about 1. */
function ridges(x: number, z: number): number {
  let sum = 0
  let carry = 1
  for (let octave = 0, size = 1, share = 0.54; octave < 5; octave += 1, size *= 2.13, share *= 0.5) {
    const fold = 1 - Math.abs(noise(x * size + octave * 17.3, z * size - octave * 9.7) * 2 - 1)
    const crest = fold * fold * carry
    sum += crest * share
    carry = clamp01(crest * 2.2)
  }
  return sum
}

/** Where a peak stands. The land carries on after the end of the road. */
function middleOf(site: Site, { s, x }: Peak): THREE.Vector3 {
  const last = site.track.end - 4
  return new THREE.Vector3(0, 0, Math.min(0, last - s)).applyMatrix4(roadMatrix(Math.min(s, last), x, 0, undefined, true))
}

function peakShape(site: Site, peak: Peak, middle: THREE.Vector3): THREE.BufferGeometry {
  const { track } = site
  const frame = createFrame()
  let radius = peak.radius
  for (let s = track.start; s < track.end; s += 20) {
    const { position } = track.frameAt(s, frame)
    radius = Math.min(radius, Math.hypot(position.x - middle.x, position.z - middle.z) - CLEARANCE)
  }
  if (radius < peak.radius * 0.5) throw new Error(`The road runs into the peak at ${peak.s}.`)
  // Far peaks need fewer corners than the ones right beside the road.
  const spokes = Math.round(clamp((radius * TAU) / GRAIN / Math.max(1, Math.abs(peak.x) / 320), ...SPOKES))
  const rings = Math.round(spokes * 0.34)
  const spots: Array<readonly [x: number, z: number, height: number, crest: number]> = []
  for (let ring = 0; ring <= rings; ring += 1) {
    const out = (ring / rings) ** 1.2
    for (let spoke = 0; spoke < spokes; spoke += 1) {
      // Every other ring is turned by half a step, so the edges do not line up into stripes.
      const angle = ((spoke + (ring % 2) * 0.5) / spokes) * TAU
      const [cx, cz] = [Math.cos(angle), Math.sin(angle)]
      const [x, z] = [middle.x + cx * out * radius, middle.z + cz * out * radius]
      const folds = ridges(x / (radius * 0.62), z / (radius * 0.62))
      // Spurs run down from the summit on all sides.
      const spurs = 1 - Math.abs(noise(cx * 3.1 + middle.x + out * 0.7, cz * 3.1 + middle.z - out * 0.4) * 2 - 1)
      spots.push([x, z, (1 - out) ** 1.1 * (0.2 + folds * 0.9 + spurs * 0.42 * out) + 0.26 * (1 - out) ** 6, clamp01(folds * 0.8 + spurs * 0.3)])
    }
  }
  const top = Math.max(...spots.map(([, , height]) => height))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap(([x, z, height]) => [x, CLOUD_TOP - FOOT + (height / top) * (peak.height + FOOT), z]), 3))
  geometry.setAttribute('aCrest', new THREE.Float32BufferAttribute(spots.map(([, , , crest]) => crest), 1))
  const index: number[] = []
  const at = (ring: number, spoke: number) => ring * spokes + ((spoke + spokes) % spokes)
  for (let ring = 0; ring < rings; ring += 1) {
    for (let spoke = 0; spoke < spokes; spoke += 1) {
      const lean = ring % 2
      index.push(at(ring, spoke), at(ring, spoke + 1), at(ring + 1, spoke + lean), at(ring, spoke + 1), at(ring + 1, spoke + 1 + lean), at(ring + 1, spoke + lean))
    }
  }
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

export function raiseMountains(site: Site, peaks: readonly Peak[]): void {
  for (const peak of peaks) site.add(peakShape(site, peak, middleOf(site, peak)), site.surfaces.rock)
}

/** Dark rock where it is steep, and snow wherever snow can lie. */
export function rockMaterial(stone: THREE.Texture): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 })
  return withAir(material, { key: 'rock', lamps: false, extend: (shader) => {
    shader.uniforms.uStone = { value: stone }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCrest;\nvarying float vCrest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrest = aCrest;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        varying float vCrest;
        uniform sampler2D uStone;
        /** Stone laid on from above and from two sides, so it is never stretched down a cliff. */
        vec4 stoneAt(vec3 at, vec3 facing) {
          vec3 share = facing * facing;
          return texture2D(uStone, at.xz) * share.y + texture2D(uStone, at.zy) * share.x + texture2D(uStone, at.xy) * share.z;
        }
      `)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 facing = inverseTransformDirection(normalize(vNormal), viewMatrix);
        vec4 grain = stoneAt(vWorld / 23.0, facing);
        vec4 folds = stoneAt(vWorld.zyx / 118.0, facing.zyx);
        float broken = smoothstep(0.3, 0.72, folds.a * 0.55 + grain.a * 0.45);
        float layers = texture2D(uNoise, vec2((vWorld.x + vWorld.z) * 0.0041, vWorld.y * 0.011 + (vWorld.x - vWorld.z) * 0.0052)).a;
        float snow = smoothstep(0.55, 0.63, facing.y + (broken - 0.55) * 0.85 + (0.42 - vCrest) * 0.5 + (vWorld.y - 60.0) * 0.0006);
        vec3 cliff = mix(vec3(0.10, 0.095, 0.12), vec3(0.24, 0.20, 0.20), layers) * (0.35 + broken * 1.3);
        diffuseColor.rgb = mix(cliff, vec3(0.80, 0.85, 0.94), snow);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 tilt = (grain.rg * 1.1 + folds.rg * 0.9 - 1.0) * mix(1.7, 0.45, snow);
        normal = normalize(normal + (viewMatrix * vec4(tilt.x, (tilt.x + tilt.y) * 0.4, tilt.y, 0.0)).xyz);
      `)
  } })
}
