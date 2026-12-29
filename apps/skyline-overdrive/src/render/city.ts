import * as THREE from 'three'
import { TAU } from '../sim/math'
import { Rng } from '../sim/rng'
import { createFrame, frameAt, TRACK_END, TRACK_START, TUNNEL } from '../sim/track'
import { CLOUD_TOP, withAir } from './atmosphere'
import { Modeler } from './modeling'
import { CLOUDS } from './skies'

/** Towers that stand in the clouds. Walls get one shared material that draws the windows itself. */

interface Site {
  x: number
  z: number
  radius: number
}

interface TowerPlan extends Site {
  turn: number
  width: number
  depth: number
  top: number
  style: number
  seed: number
  tint: number
}

const BASE = CLOUD_TOP - 46

/** Kind of building, then two dice rolls that make each one different. */
type Facade = readonly [style: number, seed: number, tint: number]
type Corners = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
/** Shop windows inside the hall the road runs through. */
export const SHOPS = 4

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

  /** Walls between two matching outlines. Corners stay sharp unless `smooth`. */
  storey(lower: THREE.Vector3[], upper: THREE.Vector3[], facade: Facade, smooth: boolean): void {
    const count = lower.length
    let u = 0
    const middle = lower.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / count)
    const out = (point: THREE.Vector3) => point.clone().sub(middle).setY(0).normalize()
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count
      const width = lower[i].distanceTo(lower[j])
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

/** Glass walls. Each pane leans its own way by a hair, so the sky they mirror breaks up from one to the next. */
const FACADE = /* glsl */ `
flat varying vec3 vFacade;
varying vec2 vWall;
float pick(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vFacade.y * 41.7) * 43758.5453); }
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

/** A room with a lamp in its ceiling, seen through one spot on its window. Sizes are metres, and z points in. */
float roomBehind(vec2 at, vec2 size, vec3 ray, float dice) {
  vec3 room = vec3(size, 5.0 + dice * 3.0);
  vec3 way = vec3(abs(ray.x) < 1e-3 ? 1e-3 : ray.x, abs(ray.y) < 1e-3 ? 1e-3 : ray.y, max(ray.z, 1e-3));
  vec3 far = (step(vec3(0.0), way) * room - vec3(at, 0.0)) / way;
  float reach = min(far.x, min(far.y, far.z));
  vec3 hit = vec3(at, 0.0) + way * reach;
  float deep = hit.z / room.z;
  if (reach == far.y) return way.y > 0.0 ? 0.75 + 3.2 * smoothstep(0.18, 0.1, abs(deep - 0.45)) : 0.16;
  // Shelves and desks stand against the walls.
  float along = reach == far.z ? hit.x : hit.z;
  float stuff = step(hit.y, 0.5 + 1.5 * fract(sin(floor(along * 1.3) * 37.7 + dice * 91.0) * 4375.5));
  return mix(0.8 - 0.25 * hit.y / size.y, 0.2, stuff * 0.8) * (reach == far.z ? 0.9 : 0.6);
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
      // Lights carry much further through haze than walls do.
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        float haze = hazeTo(vWorld, cameraPosition, length(vWorld - cameraPosition));
        gl_FragColor.rgb += windows * (exp(-haze * 0.28) - exp(-haze));
      `)
      .replace('#include <map_fragment>', /* glsl */ `
        int style = int(vFacade.x + 0.5);
        // Window size, frame thickness and frame colour for four kinds of building, and for shops.
        vec2 bay = style == 0 ? vec2(1.5, 3.3) : style == 1 ? vec2(5.0, 3.3) : style == 2 ? vec2(1.1, 6.6) : style == 3 ? vec2(2.2, 3.3) : vec2(3.3333, 5.2);
        vec2 frameSize = style == 0 ? vec2(0.045, 0.10) : style == 1 ? vec2(0.012, 0.27) : style == 2 ? vec2(0.24, 0.05) : style == 3 ? vec2(0.2, 0.2) : vec2(0.02, 0.06);
        vec3 frameTone = style == 0 ? vec3(0.16, 0.18, 0.21) : style == 1 ? vec3(0.52, 0.48, 0.44) : style == 2 ? vec3(0.30, 0.25, 0.22) : style == 3 ? vec3(0.56, 0.50, 0.45) : vec3(0.12, 0.085, 0.05);
        frameTone *= 0.75 + vFacade.z * 0.5;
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
      `)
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
          float wide = style == 1 ? 1.0 : 3.0;
          vec2 room = vec2(floor(id.x / wide), id.y);
          float chance = pick(room), mood = pick(room + 5.0);
          float floorLit = step(0.62, pick(vec2(7.0, id.y)));
          float roomLit = shop ? step(0.08, chance) * 0.95 : step(mix(0.88, 0.46, floorLit), chance) * (0.55 + 0.45 * step(0.12, pick(id + 2.0)));
          float dusk = shop ? 1.0 : mix(0.22, 1.0, max(uNight, uStorm * 0.8));
          vec3 lampTone = mix(vec3(1.0, 0.62, 0.30), vec3(0.72, 0.86, 1.0), step(0.78, pick(room.yx + 11.0)));
          if (shop) lampTone = mix(lampTone, chance < 0.3 ? vec3(1.0, 0.42, 0.34) : vec3(0.42, 0.88, 0.86), step(0.62, mood) * 0.55);
          vec2 size = bay * vec2(wide, 1.0);
          vec2 at = vec2(fract(cell.x / wide), local.y) * size;
          float inside = roomBehind(at, size, vec3(dot(-toEye, side), -toEye.y, dot(toEye, out_)), mood);
          float lit = mix(shop ? 0.45 : 0.33, roomLit * inside, detail);
          windows = lampTone * lit * glassMask * dusk * (0.7 + 0.8 * mood) * (1.0 - pow(1.0 - square, 3.0));
          totalEmissiveRadiance += windows;
        }
      `.replaceAll('SHOPS', String(SHOPS)))
  } })
}

function outline(plan: TowerPlan, sides: number, square: number, scale: number, twist: number, y: number): THREE.Vector3[] {
  const angle = plan.turn + twist
  const c = Math.cos(angle)
  const k = Math.sin(angle)
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * TAU
    const bend = (value: number) => Math.sign(value) * Math.pow(Math.abs(value), 2 / square)
    const corner = sides === 4 ? Math.SQRT2 : 1
    const px = (sides === 4 ? Math.cos(a) * corner : bend(Math.cos(a))) * plan.width * 0.5 * scale
    const pz = (sides === 4 ? Math.sin(a) * corner : bend(Math.sin(a))) * plan.depth * 0.5 * scale
    return new THREE.Vector3(plan.x + px * c - pz * k, y, plan.z + px * k + pz * c)
  })
}

/** Slots match STRUCTURE_COLORS. */
function crown(props: Modeler, plan: TowerPlan, y: number, scale: number, rng: Rng): void {
  const turn = new THREE.Matrix4().makeRotationY(-plan.turn).setPosition(plan.x, y, plan.z)
  props.at(turn, () => {
    const w = plan.width * scale
    const d = plan.depth * scale
    props.paint(1, 0.7, 0.2).move(0, 0.15, 0, () => props.box(w * 1.01, 0.5, d * 1.01))
    props.paint(0, 0.85, 0).move(0, 1.6, 0, () => props.box(w * 0.62, 3, d * 0.56))
    if (rng.chance(0.5)) {
      const height = rng.range(9, 26)
      props.paint(2, 0.4, 0.8).rod([w * 0.16, 2, 0], [w * 0.16, height, 0], [0.32, 0.06], 6)
      props.paint(4, 0.4, 0, 7).move(w * 0.16, height, 0, () => props.ball(0.42, 6, 8))
    }
    if (rng.chance(0.42)) {
      // Light line around the roof edge.
      props.paint(rng.chance(0.6) ? 5 : 7, 0.4, 0, 1.5)
      props.move(0, 0.5, d * 0.507, () => props.box(w * 1.02, 0.28, 0.12))
      props.move(0, 0.5, -d * 0.507, () => props.box(w * 1.02, 0.28, 0.12))
      props.move(w * 0.507, 0.5, 0, () => props.box(0.12, 0.28, d * 1.02))
      props.move(-w * 0.507, 0.5, 0, () => props.box(0.12, 0.28, d * 1.02))
    }
  })
}

function raise(walls: WallBuilder, props: Modeler, plan: TowerPlan, rng: Rng): void {
  const facade: Facade = [plan.style, plan.seed, plan.tint]
  const height = plan.top - BASE
  const kind = rng.next()
  if (kind < 0.42) {
    // Stepped slab.
    const tiers = 1 + Math.floor(rng.next() * 3)
    let from = BASE
    for (let tier = 0; tier < tiers; tier += 1) {
      const scale = 1 - tier * 0.19
      const to = tier === tiers - 1 ? plan.top : BASE + height * (0.62 + tier * 0.17)
      walls.storey(outline(plan, 4, 2, scale, 0, from), outline(plan, 4, 2, scale, 0, to), facade, false)
      if (tier < tiers - 1) {
        props.at(new THREE.Matrix4().makeRotationY(-plan.turn).setPosition(plan.x, to, plan.z), () =>
          props.paint(0, 0.85, 0).box(plan.width * scale * 1.02, 0.7, plan.depth * scale * 1.02))
      }
      from = to
    }
    crown(props, plan, plan.top, 1 - (tiers - 1) * 0.19, rng)
    return
  }
  // Rounded tower, sometimes twisting or tapering as it climbs.
  const twist = kind < 0.68 ? rng.range(-1.2, 1.2) : 0
  const taper = kind < 0.68 ? 0.12 : rng.range(0.1, 0.42)
  const square = rng.range(2.2, 5)
  const levels = 9
  const scaleAt = (t: number) => 1 - taper * t * t
  for (let i = 0; i < levels; i += 1) {
    const a = i / levels
    const b = (i + 1) / levels
    walls.storey(
      outline(plan, 24, square, scaleAt(a), twist * a, BASE + height * a),
      outline(plan, 24, square, scaleAt(b), twist * b, BASE + height * b),
      facade, true,
    )
  }
  crown(props, { ...plan, turn: plan.turn + twist, width: plan.width * 0.86, depth: plan.depth * 0.86 }, plan.top, scaleAt(1), rng)
}

const SECTOR = 520

export interface City {
  group: THREE.Group
  dispose: () => void
}

export function createCity(structure: THREE.Material, wallMaterial: THREE.Material, density: number): City {
  const rng = new Rng(20260)
  const roadPoints = sampleRoad()
  const sites: Site[] = []
  const sectors = new Map<string, { walls: WallBuilder; props: Modeler }>()

  const clearOfRoad = (x: number, z: number, room: number) =>
    roadPoints.every((point) => Math.hypot(point.x - x, point.z - z) > room)
  const clearOfTowers = (x: number, z: number, room: number) =>
    sites.every((site) => Math.hypot(site.x - x, site.z - z) > site.radius + room)

  const build = (x: number, z: number, roadY: number, near: boolean, tall: number) => {
    const width = rng.range(16, near ? 30 : 46)
    const depth = rng.range(16, near ? 30 : 46)
    const radius = Math.hypot(width, depth) / 2
    if (!clearOfRoad(x, z, radius + 15) || !clearOfTowers(x, z, radius + 5)) return
    sites.push({ x, z, radius })
    const plan: TowerPlan = {
      x, z, radius, width, depth, turn: rng.next() * TAU,
      top: Math.max(roadY + tall, CLOUD_TOP + 16),
      style: Math.floor(rng.next() * 4), seed: rng.next(), tint: rng.next(),
    }
    const key = `${Math.floor(x / SECTOR)}:${Math.floor(z / SECTOR)}`
    let sector = sectors.get(key)
    if (!sector) {
      sector = { walls: new WallBuilder(), props: new Modeler() }
      sectors.set(key, sector)
    }
    raise(sector.walls, sector.props, plan, rng)
  }

  const frame = createFrame()
  for (let s = TRACK_START; s < TRACK_END; s += 30 / density) {
    if (s > TUNNEL.from - 130 && s < TUNNEL.to + 130) continue
    const { position, right } = frameAt(s, frame)
    const { chance, low, high } = districtAt(s)
    for (const side of [-1, 1]) {
      if (!rng.chance(chance)) continue
      const distance = 34 + Math.pow(rng.next(), 1.7) * 280
      build(position.x + right.x * side * distance, position.z + right.z * side * distance, position.y, distance < 90,
        rng.range(low, high))
    }
  }
  // Far skyline, fading into the haze.
  for (let i = 0; i < 260 * density; i += 1) {
    const { position } = frameAt(rng.range(0, TRACK_END), frame)
    const angle = rng.next() * TAU
    const distance = rng.range(380, 1300)
    build(position.x + Math.cos(angle) * distance, position.z + Math.sin(angle) * distance, 0, false, rng.range(-14, 120))
  }

  const group = new THREE.Group()
  const geometries: THREE.BufferGeometry[] = []
  for (const { walls, props } of sectors.values()) {
    for (const [geometry, material] of [[walls.build(), wallMaterial], [props.build(), structure]] as const) {
      geometries.push(geometry)
      group.add(new THREE.Mesh(geometry, material))
    }
  }
  return {
    group,
    dispose: () => geometries.forEach((geometry) => geometry.dispose()),
  }
}

/** Open views at sunset, a forest of glass around the atrium, bright canyons at night. */
function districtAt(s: number): { chance: number; low: number; high: number } {
  if (s < 1150) return { chance: 0.34, low: -22, high: 46 }
  if (s < 1950) return { chance: 0.95, low: 10, high: 120 }
  if (s < 3050) return { chance: 0.5, low: 0, high: 90 }
  if (s < 4300) return { chance: 0.85, low: -6, high: 105 }
  return { chance: 0.5, low: -20, high: 50 }
}

function sampleRoad(): Array<{ x: number; z: number }> {
  const points: Array<{ x: number; z: number }> = []
  const frame = createFrame()
  for (let s = TRACK_START; s < TRACK_END; s += 14) {
    const { position } = frameAt(s, frame)
    points.push({ x: position.x, z: position.z })
  }
  return points
}
