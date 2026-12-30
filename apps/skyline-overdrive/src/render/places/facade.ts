import * as THREE from 'three'
import { CLOUD_TOP, withAir } from '../atmosphere'
import { shapeFrom } from '../shape'
import { CLOUDS } from '../skies'

/** Walls for towers, and one shared material that draws the windows itself. */

/** World height where every tower starts, well below the clouds. */
export const BASE = CLOUD_TOP - 46

/** From one floor to the next, in metres. */
export const STOREY = 3.3

/** Kind of building, then two dice rolls that make each one different. */
export type Facade = readonly [style: number, seed: number, tint: number]
type Corners = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]

/** Glass all over, long bands of glass, tall ribs, and square holes in thick stone. */
export const GLAZED = 0
export const BANDED = 1
export const RIBBED = 2
export const PUNCHED = 3
/** Shop windows inside the hall the road runs through. */
export const SHOPS = 4
/** Tall windows between white fins, in a building where nearly everyone is awake. */
export const WARDS = 5
/** From one fin to the next, in metres. */
export const WARD_BAY = 2.8

/** How each kind of wall is divided up. Sizes are in metres, and frames are a share of one window. */
interface Kind {
  window: readonly [width: number, height: number]
  frame: readonly [side: number, sill: number]
  tone: readonly [number, number, number]
  /** How far the glass sits back. */
  recess: number
}

const KINDS: readonly Kind[] = [
  { window: [1.5, STOREY], frame: [0.045, 0.1], tone: [0.16, 0.18, 0.21], recess: 0.16 },
  { window: [5, STOREY], frame: [0.012, 0.27], tone: [0.52, 0.48, 0.44], recess: 0.36 },
  { window: [1.1, STOREY * 2], frame: [0.24, 0.05], tone: [0.3, 0.25, 0.22], recess: 0.46 },
  { window: [2.2, STOREY], frame: [0.2, 0.2], tone: [0.56, 0.5, 0.45], recess: 0.44 },
  { window: [10 / 3, 5.2], frame: [0.02, 0.06], tone: [0.12, 0.085, 0.05], recess: 0.1 },
  { window: [WARD_BAY, STOREY * 2], frame: [0.19, 0.03], tone: [0.78, 0.74, 0.74], recess: 0.5 },
]

/** Width of one window. */
export const windowOf = (style: number) => KINDS[style].window[0]

/** Shader code that looks one thing up by `style`. */
function byStyle(key: keyof Kind): string {
  const number = (value: number) => value.toFixed(4)
  const written = KINDS.map((kind) => {
    const value = kind[key]
    return typeof value === 'number' ? number(value) : `vec${value.length}(${value.map(number).join(', ')})`
  })
  return written.reduceRight((rest, value, style) => `style == ${style} ? ${value} : ${rest}`)
}

/** Level direction square to the wall between two points, pointing away from `middle`. */
function facingAway(a: THREE.Vector3, b: THREE.Vector3, middle: THREE.Vector3): THREE.Vector3 {
  const normal = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize()
  return normal.dot(a.clone().sub(middle)) < 0 ? normal.negate() : normal
}

/** How long each side of an outline is. */
export const sidesOf = (outline: readonly THREE.Vector3[]) => outline.map((point, i) => point.distanceTo(outline[(i + 1) % outline.length]))

/** The same, stretched a little so that no window gets cut in half: on each side of a building with corners, or once all the way round. */
export function wholeWindows(outline: readonly THREE.Vector3[], style: number, smooth: boolean): number[] {
  const sides = sidesOf(outline)
  const width = windowOf(style)
  const whole = (length: number) => Math.max(1, Math.round(length / width)) * width
  if (!smooth) return sides.map(whole)
  const around = sides.reduce((sum, side) => sum + side, 0)
  return sides.map((side) => (side * whole(around)) / around)
}

export class WallBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly facades: number[] = []
  private readonly index: number[] = []

  /** Walls between two matching outlines. Corners stay sharp unless `smooth`. `spans` is how many metres of windows go on each side: share it, and they line up from one storey to the next. */
  storey(lower: THREE.Vector3[], upper: THREE.Vector3[], facade: Facade, smooth: boolean, spans = sidesOf(lower)): void {
    const count = lower.length
    let u = 0
    const middle = lower.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / count)
    const out = (point: THREE.Vector3) => point.clone().sub(middle).setY(0).normalize()
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count
      const flat = facingAway(lower[i], lower[j], middle)
      this.panel(
        [lower[i], lower[j], upper[j], upper[i]], smooth ? [out(lower[i]), out(lower[j])] : [flat, flat],
        [u, u + spans[i]], [lower[i].y - BASE, upper[i].y - BASE], facade,
      )
      u += spans[i]
    }
  }

  /**
   * One flat piece of wall. Corners go from the bottom left round to the top right, or the mirror image of that.
   * `across` and `up` place it on the pattern of windows, in metres. Seen from outside, the pattern always runs to
   * the right, whichever way the corners go, or the rooms behind the windows would slide the wrong way.
   */
  panel(corners: Corners, [start, end]: [THREE.Vector3, THREE.Vector3], [from, to]: [number, number], up: [number, number], facade: Facade): void {
    const base = this.positions.length / 3
    const along = corners[1].clone().sub(corners[0])
    const mirrored = (along.x * start.z - along.z * start.x) * (to - from) < 0
    const across = mirrored ? [-from, -to] : [from, to]
    corners.forEach((p, i) => {
      const n = i === 0 || i === 3 ? start : end
      this.positions.push(p.x, p.y, p.z)
      this.normals.push(n.x, n.y, n.z)
      this.uvs.push(across[i === 0 || i === 3 ? 0 : 1], up[i < 2 ? 0 : 1])
      this.facades.push(...facade)
    })
    const [a, b, , d] = corners
    const front = new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a))
    if (front.dot(start) > 0) this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    else this.index.push(base, base + 2, base + 1, base, base + 3, base + 2)
  }

  build(): THREE.BufferGeometry {
    const geometry = shapeFrom({ position: [this.positions, 3], normal: [this.normals, 3], uv: [this.uvs, 2], facade: [this.facades, 3] }, this.index)
    geometry.computeBoundingSphere()
    return geometry
  }
}

/** What every wall with rooms behind it needs: dice that each building rolls for itself, and the rooms. */
export const WINDOW_KIT = /* glsl */ `
float pick(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vFacade.y * 41.7) * 43758.5453); }

/** Where a look through a window ends, in metres from the lower left corner of the room, and in \`w\` on what: 0 the ceiling or floor, 1 a side, 2 the back. */
vec4 lookInside(vec2 at, vec3 room, vec3 ray) {
  vec3 way = vec3(abs(ray.x) < 1e-3 ? 1e-3 : ray.x, abs(ray.y) < 1e-3 ? 1e-3 : ray.y, max(ray.z, 1e-3));
  vec3 far = (step(vec3(0.0), way) * room - vec3(at, 0.0)) / way;
  float reach = min(far.x, min(far.y, far.z));
  return vec4(vec3(at, 0.0) + way * reach, reach == far.y ? 0.0 : reach == far.x ? 1.0 : 2.0);
}

/** A room with a lamp in its ceiling, seen through one spot on its window. Sizes are metres, and z points in. */
float roomBehind(vec2 at, vec2 size, vec3 ray, float dice) {
  vec3 room = vec3(size, 5.0 + dice * 3.0);
  vec4 hit = lookInside(at, room, ray);
  if (hit.w < 0.5) return hit.y > size.y * 0.5 ? 0.75 + 3.2 * smoothstep(0.18, 0.1, abs(hit.z / room.z - 0.45)) : 0.16;
  // Shelves and desks stand against the walls.
  bool back = hit.w > 1.5;
  float stuff = step(hit.y, 0.5 + 1.5 * fract(sin(floor((back ? hit.x : hit.z) * 1.3) * 37.7 + dice * 91.0) * 4375.5));
  return mix(0.8 - 0.25 * hit.y / size.y, 0.2, stuff * 0.8) * (back ? 0.9 : 0.6);
}
`

/**
 * Glass walls. Each pane leans its own way by a hair, so the sky they mirror breaks up from one to the next.
 * The glass sits back in the wall, so a look from the side also lands on the sides of the opening.
 */
const FACADE = /* glsl */ `
flat varying vec3 vFacade;
varying vec2 vWall;
/** Lamp light that has to get through the haze. */
vec3 windows = vec3(0.0);
/** Straight out of the wall, and along it to the right as seen from outside. */
vec3 wallOut, wallSide;
/** Which way the side of an opening faces, and how much of this pixel shows one. */
vec3 jambOut;
float jamb = 0.0;
${WINDOW_KIT}
float pane(float x, float gap, float soft) {
  return smoothstep(gap - soft, gap + soft, x) * smoothstep(gap - soft, gap + soft, 1.0 - x);
}
float opening(vec2 x, vec2 gap, vec2 soft) { return pane(x.x, gap.x, soft.x) * pane(x.y, gap.y, soft.y); }

/** What the walls between the windows are made of: sandstone, brick, white plaster or slate. */
vec3 stone(float dice) {
  return dice < 0.36 ? vec3(0.56, 0.50, 0.45) : dice < 0.6 ? vec3(0.42, 0.25, 0.18) : dice < 0.84 ? vec3(0.68, 0.66, 0.64) : vec3(0.21, 0.21, 0.24);
}

/** What the glass shows in one direction: the sky, and other towers standing in front of it. */
vec3 mirrored(vec3 dir) {
  vec3 up = vec3(dir.x, abs(dir.y), dir.z);
  float toKey = acos(clamp(dot(dir, uKeyDir), -1.0, 1.0));
  vec3 c = skyGradient(up) + uKeyColor * (1.0 - uStorm) * (smoothstep(0.06, 0.04, toKey) * 3.0 + exp(-toKey * 9.0) * 0.22);
  c = behindClouds(c, up);
  vec2 compass = normalize(dir.xz + vec2(1e-5));
  float mass = textureLod(uNoise, compass * 0.21 + vFacade.yz * 3.0, 0.0).a + step(0.5, textureLod(uNoise, compass * 0.9 + vFacade.zy, 0.0).b) * 0.12;
  float skyline = smoothstep(0.36, 0.72, mass) * 0.42;
  vec3 tower = airAlong(vec3(dir.x, 0.0, dir.z)) * 0.42;
  return mix(c, tower, smoothstep(0.015, -0.015, dir.y - skyline) * 0.85);
}
`

/** Hands every spot on a wall its building's dice, and its place on the pattern of windows. */
export function carryFacade(shader: { vertexShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 facade;\nflat varying vec3 vFacade;\nvarying vec2 vWall;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade;\nvWall = uv;')
}

export function facadeMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.85 })
  const styles = { WARDS, SHOPS, BANDED, PUNCHED }
  const numbered = (glsl: string) => Object.entries(styles).reduce((code, [name, style]) => code.replaceAll(name, String(style)), glsl)
  return withAir(material, { key: 'facade', extend: (shader) => {
    carryFacade(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CLOUDS}\n${FACADE}`)
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        float dist = length(vWorld - cameraPosition);
        gl_FragColor.rgb += chill(windows * gleam(hazeTo(vWorld, cameraPosition, dist), dist), dist);
      `)
      .replace('#include <map_fragment>', numbered(/* glsl */ `
        int style = int(vFacade.x + 0.5);
        bool awake = style == WARDS;
        bool shop = style == SHOPS;
        vec2 bay = ${byStyle('window')};
        vec2 frameSize = ${byStyle('frame')};
        vec3 frameTone = ${byStyle('tone')};
        float recess = ${byStyle('recess')};
        if (!awake) frameTone = (style == BANDED || style == PUNCHED ? stone(vFacade.z) : frameTone) * (0.75 + fract(vFacade.z * 7.0) * 0.5);

        vec3 toEye = normalize(cameraPosition - vWorld);
        wallOut = inverseTransformDirection(normalize(vNormal), viewMatrix);
        wallSide = normalize(vec3(wallOut.z, 0.0, -wallOut.x) + vec3(1e-5, 0.0, 0.0));
        // The look from the eye, along the wall, up it and into it.
        vec3 ray = vec3(dot(-toEye, wallSide), -toEye.y, max(dot(toEye, wallOut), 0.03));

        vec2 cell = vWall / bay;
        vec2 id = floor(cell);
        vec2 local = fract(cell);
        vec2 soft = clamp(fwidth(cell) * 0.7, 0.001, 0.5);
        float detail = 1.0 - smoothstep(0.35, 1.1, max(soft.x, soft.y) * 2.0);

        // Through the opening a look ends on the glass, or on a side of the opening before it gets there.
        vec2 ahead = step(vec2(0.0), ray.xy);
        vec2 way = (ahead * 2.0 - 1.0) * max(abs(ray.xy), vec2(1e-3));
        vec2 until = (mix(frameSize, 1.0 - frameSize, ahead) * bay - local * bay) / way;
        float toGlass = recess / ray.z;
        vec2 slip = way * toGlass / bay;
        vec2 onGlass = local + slip;
        float open = opening(local, frameSize, soft);
        float reached = opening(onGlass, frameSize, soft);
        vec2 share = clamp(1.0 - frameSize * 2.0 - abs(slip), 0.0, 1.0);
        float glassMask = mix(share.x * share.y, open * reached, detail);
        jamb = open * (1.0 - reached) * detail;
        bool sideways = until.x < until.y;
        jambOut = sideways ? wallSide * (1.0 - 2.0 * ahead.x) : vec3(0.0, 1.0 - 2.0 * ahead.y, 0.0);
        float deep = clamp(min(until.x, until.y) / toGlass, 0.0, 1.0);

        // Where the sun gets past the edges of the opening and down to the glass.
        vec3 key = vec3(dot(uKeyDir, wallSide), uKeyDir.y, dot(uKeyDir, wallOut));
        float sunny = opening(onGlass + key.xy / max(key.z, 0.05) * recess / bay, frameSize, soft + 0.02) * step(0.0, key.z);

        float grime = texture2D(uNoise, vWall * vec2(0.021, 0.006)).a;
        vec3 wallTone = frameTone * (0.7 + grime * 0.6) * (1.0 + (pick(id + 9.0) - 0.5) * 0.12 * detail);
        diffuseColor.rgb = wallTone * (1.0 - glassMask) * (1.0 - jamb * (0.15 + 0.45 * deep));

        // Some people pull the blinds down.
        float drawn = style == BANDED || style == PUNCHED ? step(0.5, pick(id + 8.0)) * (0.2 + 0.7 * pick(id + 6.0)) : 0.0;
        float blind = drawn > 0.0 ? smoothstep(-soft.y, soft.y, (onGlass.y - frameSize.y) / (1.0 - 2.0 * frameSize.y) - 1.0 + drawn) * detail : 0.0;
        diffuseColor.rgb += vec3(0.50, 0.44, 0.37) * blind * glassMask * (0.35 + 0.65 * sunny);
      `))
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        normal = normalize(mix(normal, (viewMatrix * vec4(jambOut, 0.0)).xyz, jamb));
      `)
      .replace('#include <emissivemap_fragment>', numbered(/* glsl */ `
        {
          vec2 lean = (vec2(pick(id + 1.0), pick(id + 4.0)) - 0.5) * 0.035 * detail;
          vec3 facing = normalize(wallOut + wallSide * lean.x + vec3(0.0, lean.y, 0.0));
          float square = clamp(dot(facing, toEye), 0.0, 1.0);
          vec3 tint = mix(vec3(0.26, 0.33, 0.38), vec3(0.42, 0.36, 0.33), vFacade.z) * (0.85 + 0.3 * pick(id + 3.0) * detail);
          vec3 bounce = reflect(-toEye, facing);
          vec3 seen = shop ? vec3(1.0, 0.72, 0.42) * (0.08 + 0.6 * smoothstep(0.1, 0.9, bounce.y)) : mirrored(bounce);
          // Near its edges the glass mirrors the sides of the opening instead of the sky.
          float skyward = mix(1.0, opening(onGlass + slip, frameSize, soft + 0.03), detail);
          seen = mix(wallTone * airAlong(wallOut) * 0.4, seen, skyward);
          vec3 clean = shop ? vec3(0.06) : tint;
          totalEmissiveRadiance += seen * (clean + (1.0 - clean) * pow(1.0 - square, 5.0)) * glassMask * (1.0 - blind * 0.6);

          // Rooms are a few windows wide. Whole floors tend to be lit together, with odd rooms on or off.
          float wide = awake ? 2.0 : style == BANDED ? 1.0 : 3.0;
          vec2 room = vec2(floor(id.x / wide), id.y);
          float chance = pick(room), mood = pick(room + 5.0);
          float floorLit = step(0.62, pick(vec2(7.0, id.y)));
          float roomLit = shop ? step(0.08, chance) * 0.95 : awake ? 0.7 + 0.3 * chance : step(mix(0.88, 0.46, floorLit), chance) * (0.55 + 0.45 * step(0.12, pick(id + 2.0)));
          float dusk = shop ? 1.0 : mix(awake ? 0.75 : 0.22, 1.0, max(uNight, uStorm * 0.8));
          vec3 lampTone = mix(vec3(1.0, 0.62, 0.30), vec3(0.72, 0.86, 1.0), step(0.78, pick(room.yx + 11.0)));
          if (shop) lampTone = mix(lampTone, chance < 0.3 ? vec3(1.0, 0.42, 0.34) : vec3(0.42, 0.88, 0.86), step(0.62, mood) * 0.55);
          vec2 at = vec2(id.x - room.x * wide, 0.0) + clamp(onGlass, 0.0, 1.0);
          float inside = mix(roomBehind(at * bay, bay * vec2(wide, 1.0), ray, mood), 0.6, blind);
          float lit = mix(shop ? 0.45 : 0.33, roomLit * inside, detail);
          float strength = awake ? 0.95 + 0.3 * mood : 0.7 + 0.8 * mood;
          windows = lampTone * lit * glassMask * dusk * strength * (1.0 - pow(1.0 - square, 3.0));
          totalEmissiveRadiance += windows;
        }
      `))
  } })
}
