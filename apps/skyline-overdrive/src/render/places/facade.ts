import * as THREE from 'three'
import { CLOUD_TOP, withAir } from '../atmosphere'
import { CLOUDS } from '../skies'

/** Walls for towers, and one shared material that draws the windows itself. */

/** World height where every tower starts, well below the clouds. */
export const BASE = CLOUD_TOP - 46

/** Kind of building, then two dice rolls that make each one different. */
export type Facade = readonly [style: number, seed: number, tint: number]
type Corners = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
/** Shop windows inside the hall the road runs through. */
export const SHOPS = 4
/** Tall windows between white fins, in a building where nearly everyone is awake. */
export const WARDS = 5
/** From one fin to the next, in metres. */
export const WARD_BAY = 2.8

/** Level direction square to the wall between two points, pointing away from `middle`. */
function facingAway(a: THREE.Vector3, b: THREE.Vector3, middle: THREE.Vector3): THREE.Vector3 {
  const normal = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize()
  return normal.dot(a.clone().sub(middle)) < 0 ? normal.negate() : normal
}

export class WallBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly facades: number[] = []
  private readonly index: number[] = []

  /** Walls between two matching outlines. Corners stay sharp unless `smooth`. Windows are counted out along `grid`: share it, and they line up from one storey to the next. */
  storey(lower: THREE.Vector3[], upper: THREE.Vector3[], facade: Facade, smooth: boolean, grid = lower): void {
    const count = lower.length
    let u = 0
    const middle = lower.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / count)
    const out = (point: THREE.Vector3) => point.clone().sub(middle).setY(0).normalize()
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count
      const width = grid[i].distanceTo(grid[j])
      const flat = facingAway(lower[i], lower[j], middle)
      this.panel(
        [lower[i], lower[j], upper[j], upper[i]], smooth ? [out(lower[i]), out(lower[j])] : [flat, flat],
        [u, u + width], [lower[i].y - BASE, upper[i].y - BASE], facade,
      )
      u += width
    }
  }

  /**
   * One flat piece of wall. Corners go from the bottom left round to the top right, or the mirror image of that.
   * `across` and `up` place it on the pattern of windows, in metres.
   */
  panel(corners: Corners, [start, end]: [THREE.Vector3, THREE.Vector3], across: [number, number], up: [number, number], facade: Facade): void {
    const base = this.positions.length / 3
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
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('facade', new THREE.Float32BufferAttribute(this.facades, 3))
    geometry.setIndex(this.index)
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

/** Glass walls. Each pane leans its own way by a hair, so the sky they mirror breaks up from one to the next. */
const FACADE = /* glsl */ `
flat varying vec3 vFacade;
varying vec2 vWall;
${WINDOW_KIT}
float pane(float x, float gap, float soft) {
  return smoothstep(gap - soft, gap + soft, x) * smoothstep(gap - soft, gap + soft, 1.0 - x);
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

export function facadeMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.85 })
  return withAir(material, { key: 'facade', extend: (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        attribute vec3 facade;
        flat varying vec3 vFacade;
        varying vec2 vWall;
      `)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade;\nvWall = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CLOUDS}\n${FACADE}\nvec3 windows = vec3(0.0);`)
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        float dist = length(vWorld - cameraPosition);
        gl_FragColor.rgb += windows * gleam(hazeTo(vWorld, cameraPosition, dist), dist);
      `)
      .replace('#include <map_fragment>', /* glsl */ `
        int style = int(vFacade.x + 0.5);
        bool awake = style == WARDS;
        // Window size, frame thickness and frame colour for four kinds of building, for shops and for the hospital.
        vec2 bay = awake ? vec2(WARD_BAY, 6.6) : style == 0 ? vec2(1.5, 3.3) : style == 1 ? vec2(5.0, 3.3) : style == 2 ? vec2(1.1, 6.6) : style == 3 ? vec2(2.2, 3.3) : vec2(3.3333, 5.2);
        vec2 frameSize = awake ? vec2(0.19, 0.03) : style == 0 ? vec2(0.045, 0.10) : style == 1 ? vec2(0.012, 0.27) : style == 2 ? vec2(0.24, 0.05) : style == 3 ? vec2(0.2, 0.2) : vec2(0.02, 0.06);
        vec3 frameTone = style == 0 ? vec3(0.16, 0.18, 0.21) : style == 1 ? vec3(0.52, 0.48, 0.44) : style == 2 ? vec3(0.30, 0.25, 0.22) : style == 3 ? vec3(0.56, 0.50, 0.45) : vec3(0.12, 0.085, 0.05);
        frameTone = awake ? vec3(0.78, 0.74, 0.74) : frameTone * (0.75 + vFacade.z * 0.5);
        vec2 cell = vWall / bay;
        vec2 id = floor(cell);
        vec2 local = fract(cell);
        vec2 soft = clamp(fwidth(cell) * 0.7, 0.001, 0.5);
        float detail = 1.0 - smoothstep(0.35, 1.1, max(soft.x, soft.y) * 2.0);
        float exact = pane(local.x, frameSize.x, soft.x) * pane(local.y, frameSize.y, soft.y);
        float average = (1.0 - frameSize.x * 2.0) * (1.0 - frameSize.y * 2.0);
        float glassMask = mix(average, exact, detail);
        float grime = texture2D(uNoise, vWall * vec2(0.021, 0.006)).a;
        diffuseColor.rgb = frameTone * (0.7 + grime * 0.6) * (1.0 - glassMask);
      `.replaceAll('WARDS', String(WARDS)).replaceAll('WARD_BAY', String(WARD_BAY)))
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        {
          vec3 toEye = normalize(cameraPosition - vWorld);
          vec3 out_ = inverseTransformDirection(normal, viewMatrix);
          vec3 side = normalize(vec3(out_.z, 0.0, -out_.x) + vec3(1e-5, 0.0, 0.0));
          vec2 lean = (vec2(pick(id + 1.0), pick(id + 4.0)) - 0.5) * 0.035 * detail;
          vec3 facing = normalize(out_ + side * lean.x + vec3(0.0, lean.y, 0.0));
          float square = clamp(dot(facing, toEye), 0.0, 1.0);
          vec3 tint = mix(vec3(0.26, 0.33, 0.38), vec3(0.42, 0.36, 0.33), vFacade.z) * (0.85 + 0.3 * pick(id + 3.0) * detail);
          bool shop = style == SHOPS;
          vec3 bounce = reflect(-toEye, facing);
          vec3 seen = shop ? vec3(1.0, 0.72, 0.42) * (0.08 + 0.6 * smoothstep(0.1, 0.9, bounce.y)) : mirrored(bounce);
          vec3 clean = shop ? vec3(0.06) : tint;
          totalEmissiveRadiance += seen * (clean + (1.0 - clean) * pow(1.0 - square, 5.0)) * glassMask;

          // Rooms are a few windows wide. Whole floors tend to be lit together, with odd rooms on or off.
          float wide = awake ? 2.0 : style == 1 ? 1.0 : 3.0;
          vec2 room = vec2(floor(id.x / wide), id.y);
          float chance = pick(room), mood = pick(room + 5.0);
          float floorLit = step(0.62, pick(vec2(7.0, id.y)));
          float roomLit = shop ? step(0.08, chance) * 0.95 : awake ? 0.7 + 0.3 * chance : step(mix(0.88, 0.46, floorLit), chance) * (0.55 + 0.45 * step(0.12, pick(id + 2.0)));
          float dusk = shop ? 1.0 : mix(awake ? 0.75 : 0.22, 1.0, max(uNight, uStorm * 0.8));
          vec3 lampTone = mix(vec3(1.0, 0.62, 0.30), vec3(0.72, 0.86, 1.0), step(0.78, pick(room.yx + 11.0)));
          if (shop) lampTone = mix(lampTone, chance < 0.3 ? vec3(1.0, 0.42, 0.34) : vec3(0.42, 0.88, 0.86), step(0.62, mood) * 0.55);
          vec2 size = bay * vec2(wide, 1.0);
          vec2 at = vec2(fract(cell.x / wide), local.y) * size;
          float inside = roomBehind(at, size, vec3(dot(-toEye, side), -toEye.y, dot(toEye, out_)), mood);
          float lit = mix(shop ? 0.45 : 0.33, roomLit * inside, detail);
          float strength = awake ? 0.95 + 0.3 * mood : 0.7 + 0.8 * mood;
          windows = lampTone * lit * glassMask * dusk * strength * (1.0 - pow(1.0 - square, 3.0));
          totalEmissiveRadiance += windows;
        }
      `.replaceAll('SHOPS', String(SHOPS)))
  } })
}
