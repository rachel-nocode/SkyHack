import * as THREE from 'three'
import { TAU } from '../sim/math'
import type { PickupKind } from '../sim/events'
import type { Pickup, Race } from '../sim/race'
import { ADD_LIGHT, createPaintMaterial, type PaintMaterial } from './materials'
import { heartOutline, Modeler } from './modeling'
import { roadMatrix } from './ribbon'
import type { RoadGlow } from './road-glow'
import { drawCoil, drawWeapon, WEAPON_COLORS } from './weapon-model'

/** Colour code shared with the HUD: amber hits, green heals, blue is speed, pink keeps the heart beating. */
export const PICKUP_COLORS: Record<PickupKind, string> = {
  hammer: '#ffb02e', chain: '#ffb02e', repair: '#45ff95', nitro: '#46d2ff', cell: '#ff5c8a',
}

const GLOW = 5
const SHELL = 6
const BODY = 7

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function drawRepair(m: Modeler): void {
  m.paint(SHELL, 0.4, 0.05).loft([
    { z: -0.15, y: 0, halfWidth: 0.27, halfHeight: 0.25, square: 7 }, { z: -0.12, y: 0, halfWidth: 0.31, halfHeight: 0.29, square: 7 },
    { z: 0.12, y: 0, halfWidth: 0.31, halfHeight: 0.29, square: 7 }, { z: 0.15, y: 0, halfWidth: 0.27, halfHeight: 0.25, square: 7 },
  ], 28)
  m.paint(GLOW, 0.4, 0, 3.4)
  for (const z of [-0.158, 0.158]) {
    m.move(0, 0, z, () => m.box(0.34, 0.11, 0.03))
    m.move(0, 0, z, () => m.box(0.11, 0.34, 0.034))
  }
  m.paint(BODY, 0.5, 0.4).tube([v(-0.12, 0.29, 0), v(-0.12, 0.37, 0), v(0.12, 0.37, 0), v(0.12, 0.29, 0)], 0.022, 8)
}

function drawNitro(m: Modeler): void {
  m.paint(BODY, 0.24, 0.65)
  m.place([0, 0, 0], [0, 0, Math.PI / 2], () => m.spin([
    [0.001, -0.42], [0.1, -0.41], [0.155, -0.36], [0.165, -0.28], [0.165, 0.2], [0.14, 0.29], [0.07, 0.35], [0.045, 0.37], [0.001, 0.37],
  ], 26))
  m.paint(2, 0.4, 0.8).tube([v(0, 0.36, 0), v(0, 0.47, 0)], 0.034, 10)
  m.rod([-0.09, 0.45, 0], [0.09, 0.45, 0], 0.02, 8)
  m.paint(GLOW, 0.4, 0, 3.4)
  for (const y of [-0.24, 0.16]) m.place([0, y, 0], [0, 0, Math.PI / 2], () => m.spin([[0.169, -0.022], [0.169, 0.022]], 26))
  // A lightning flash on both faces.
  for (const turn of [0, Math.PI]) {
    m.place([0, -0.03, 0], [0, turn, 0], () => m.place([0, 0, 0.172], [0, Math.PI / 2, 0], () =>
      m.plate([[0.03, 0.14], [-0.06, -0.01], [-0.005, -0.01], [-0.03, -0.14], [0.06, 0.03], [0.005, 0.03]], 0.012)))
  }
}

/** A battery for the box: a glowing core behind glass, with a heart on both faces. */
function drawCell(m: Modeler): void {
  const upright = (draw: () => void) => m.place([0, 0, 0], [0, 0, Math.PI / 2], draw)
  m.paint(BODY, 0.3, 0.6)
  upright(() => {
    m.spin([[0.001, -0.4], [0.17, -0.4], [0.2, -0.37], [0.2, -0.27], [0.17, -0.25]], 24)
    m.spin([[0.17, 0.25], [0.2, 0.27], [0.2, 0.37], [0.17, 0.4], [0.07, 0.4], [0.07, 0.45], [0.001, 0.45]], 24)
  })
  m.paint(GLOW, 0.3, 0, 1.6)
  upright(() => m.spin([[0.15, -0.25], [0.15, 0.25]], 24))
  m.paint(2, 0.35, 0.8)
  for (let i = 0; i < 4; i += 1) {
    const angle = (i + 0.5) * (Math.PI / 2)
    m.rod([Math.cos(angle) * 0.18, -0.27, Math.sin(angle) * 0.18], [Math.cos(angle) * 0.18, 0.27, Math.sin(angle) * 0.18], 0.02, 8)
  }
  m.paint(SHELL, 0.4, 0, 1.4)
  for (const turn of [Math.PI / 2, -Math.PI / 2]) m.place([0, -0.01, Math.sign(turn) * 0.17], [0, turn, 0], () => m.plate(heartOutline(0.3), 0.03))
}

function buildPickup(kind: PickupKind): THREE.BufferGeometry {
  const m = new Modeler()
  if (kind === 'repair') drawRepair(m)
  else if (kind === 'nitro') drawNitro(m)
  else if (kind === 'cell') drawCell(m)
  else if (kind === 'chain') m.at(new THREE.Matrix4().makeScale(1.25, 1.25, 1.25), () => drawCoil(m))
  else m.place([0.22, -0.26, 0], [0, Math.PI / 2, 0], () => m.place([0, 0, 0], [0.85, 0, 0], () => m.at(new THREE.Matrix4().makeScale(1.15, 1.15, 1.15), () => drawWeapon(m, 'hammer'))))
  // The hexagon that marks everything you can grab.
  m.paint(GLOW, 0.5, 0, 2.6)
  for (const [radius, thick] of [[0.74, 0.02], [0.66, 0.007]]) {
    const ring = Array.from({ length: 7 }, (_, i) => v(Math.cos((i / 6) * TAU) * radius, Math.sin((i / 6) * TAU) * radius, 0))
    m.tube(ring, thick, 6, false)
  }
  return m.build()
}

function buildMine(): THREE.BufferGeometry {
  const m = new Modeler()
  const flat = (draw: () => void) => m.place([0, 0, 0], [0, 0, Math.PI / 2], draw)
  m.paint(2, 0.6, 0.5)
  flat(() => m.spin([[0.001, 0.01], [0.42, 0.01], [0.44, 0.06], [0.34, 0.15], [0.14, 0.19], [0.001, 0.19]].reverse() as Array<[number, number]>, 24))
  m.paint(GLOW, 0.4, 0, 5)
  flat(() => m.spin([[0.09, 0.185], [0.08, 0.235], [0.001, 0.245]].reverse() as Array<[number, number]>, 16))
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * TAU
    m.paint(i % 2 ? GLOW : BODY, 0.5, 0.2, i % 2 ? 2 : 0)
    m.place([Math.cos(angle) * 0.385, 0.115, Math.sin(angle) * 0.385], [0, -angle, 0.5], () => m.box(0.03, 0.09, 0.12))
  }
  return m.build()
}

/** A fuel drum on its side, rolling around X, with two hot bands and a burning cap at each end. */
function buildBarrel(): THREE.BufferGeometry {
  const m = new Modeler()
  m.paint(BODY, 0.42, 0.35).spin([
    [0.001, -0.56], [0.36, -0.56], [0.36, -0.53], [0.41, -0.53], [0.41, -0.5], [0.39, -0.48], [0.39, -0.24], [0.42, -0.21], [0.42, -0.17], [0.39, -0.14],
    [0.39, 0.14], [0.42, 0.17], [0.42, 0.21], [0.39, 0.24], [0.39, 0.48], [0.41, 0.5], [0.41, 0.53], [0.36, 0.53], [0.36, 0.56], [0.001, 0.56],
  ], 28)
  m.paint(GLOW, 0.4, 0, 4)
  for (const x of [-0.19, 0.19]) m.move(x, 0, 0, () => m.spin([[0.424, -0.022], [0.424, 0.022]], 28))
  for (const x of [-0.565, 0.565]) m.move(x, 0, 0, () => m.ball([0.02, 0.16, 0.16], 8, 16))
  // Hazard marks across the middle, so it is plain to see that it rolls.
  m.paint(SHELL, 0.6, 0, 0.5)
  for (let i = 0; i < 8; i += 1) m.place([0, 0, 0], [(i / 8) * TAU, 0, 0.35], () => m.move(0, 0.389, 0, () => m.box(0.3, 0.014, 0.08)))
  return m.build()
}

const BEAM_VERTEX = /* glsl */ `
varying float vUp;
varying float vRim;
void main() {
  vUp = uv.y;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vRim = abs(dot(n, normalize(-view.xyz)));
  gl_Position = projectionMatrix * view;
}
`
const BEAM_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uPower;
varying float vUp;
varying float vRim;
void main() {
  float rim = clamp(vRim, 0.0, 1.0);
  gl_FragColor = vec4(uTone, pow(clamp(1.0 - vUp, 0.0, 1.0), 2.2) * rim * rim * uPower);
}
`

/** How high above the road the middle of a pickup floats. */
export const HOVERS = 1.12
/** Seen well before they can be reached, so there is time to steer for them. */
const SIGHT = 330
const MINES = 8
const BARRELS = 14
/** Half the height of a barrel that lies on its side. */
const BARREL_RADIUS = 0.42

const spinning = new THREE.Matrix4()
const SCALE = new THREE.Vector3()

interface PickupView {
  model: THREE.Mesh
  beam: THREE.Mesh
}

/** What every pickup of one kind shares. */
interface Stock {
  geometry: THREE.BufferGeometry
  paint: PaintMaterial
  beam: THREE.ShaderMaterial
}

/** Things on the road: crates to grab, mines to dodge, barrels to swing at. */
export class Props {
  readonly group = new THREE.Group()
  private pickups: PickupView[] = []
  private readonly stock: Record<PickupKind, Stock>
  private readonly beamShape = new THREE.CylinderGeometry(0.62, 0.72, 7, 20, 1, true).translate(0, 3.5, 0)
  private readonly mines: THREE.Mesh[]
  private readonly minePaint: PaintMaterial
  private readonly barrels: THREE.Mesh[]
  private readonly barrelPaint: PaintMaterial
  private readonly tones: Record<PickupKind, THREE.Color>
  private readonly alarm = new THREE.Color('#ff3018')
  /** A barrel on its way back is on the player's side. */
  private readonly returned = new THREE.Color('#7fdcff')
  private readonly trash: Array<{ dispose: () => void }> = [this.beamShape]

  constructor() {
    const kinds = Object.keys(PICKUP_COLORS) as PickupKind[]
    this.tones = Object.fromEntries(kinds.map((kind) => [kind, new THREE.Color(PICKUP_COLORS[kind])])) as Props['tones']
    this.stock = Object.fromEntries(kinds.map((kind) => [kind, this.createStock(kind)])) as Props['stock']
    this.minePaint = createPaintMaterial([...WEAPON_COLORS, '#ff3018', '#eef2f4', '#d9a520'], { motion: 0.12 })
    this.barrelPaint = createPaintMaterial([...WEAPON_COLORS, '#ff5a1e', '#ffd34a', '#9c2f1a'], { motion: 0.3, fill: 0.3 })
    this.mines = this.pool(MINES, buildMine(), this.minePaint)
    this.barrels = this.pool(BARRELS, buildBarrel(), this.barrelPaint)
  }

  private createStock(kind: PickupKind): Stock {
    const stock = {
      geometry: buildPickup(kind),
      paint: createPaintMaterial([...WEAPON_COLORS, PICKUP_COLORS[kind], '#eef2f4', CASES[kind] ?? '#24483a'], { motion: 0.12 }),
      beam: new THREE.ShaderMaterial({
        vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, side: THREE.DoubleSide,
        uniforms: { uTone: { value: this.tones[kind] }, uPower: { value: 0.75 } }, ...ADD_LIGHT,
      }),
    }
    this.trash.push(...Object.values(stock))
    return stock
  }

  private pool(count: number, geometry: THREE.BufferGeometry, paint: PaintMaterial): THREE.Mesh[] {
    this.trash.push(geometry, paint)
    const meshes = Array.from({ length: count }, () => still(new THREE.Mesh(geometry, paint)))
    this.group.add(...meshes)
    return meshes
  }

  /** Sets out everything there is to grab on a new road. */
  lay(pickups: readonly Pickup[]): void {
    for (const { model, beam } of this.pickups) this.group.remove(model, beam)
    this.pickups = pickups.map(({ kind }) => {
      const { geometry, paint, beam } = this.stock[kind]
      return { model: still(new THREE.Mesh(geometry, paint)), beam: new THREE.Mesh(this.beamShape, beam) }
    })
    for (const { model, beam } of this.pickups) {
      beam.matrixAutoUpdate = false
      this.group.add(model, beam)
    }
  }

  /** `size` shrinks the pickups, so none of them floats in front of a takedown. */
  update(race: Race, s: number, time: number, glow: RoadGlow, size: number): void {
    race.pickups.forEach((pickup, i) => {
      const { model, beam } = this.pickups[i]
      const near = !pickup.taken && pickup.s > s - 12 && pickup.s < s + SIGHT && size > 0.02
      model.visible = near
      beam.visible = near
      if (!near) return
      roadMatrix(pickup.s, pickup.x, pickup.h + HOVERS + Math.sin(time * 2.6 + i) * 0.09, model.matrix)
      model.matrix.multiply(spinning.makeRotationY(time * 1.9 + i).scale(SCALE.setScalar(size)))
      roadMatrix(pickup.s, pickup.x, 0, beam.matrix).scale(SCALE)
      model.matrixWorldNeedsUpdate = true
      beam.matrixWorldNeedsUpdate = true
      const pulse = 0.75 + 0.25 * Math.sin(time * 5 + i)
      glow.light('ring', pickup.s, pickup.x, 2.5, 2.5, this.tones[pickup.kind], 0.85 * pulse * size)
    })
    this.updateMines(race, time, glow)
    this.updateBarrels(race, time, glow)
  }

  private updateMines({ hazards }: Race, time: number, glow: RoadGlow): void {
    const blink = 0.35 + 0.65 * Math.max(0, Math.sin(time * 14))
    this.minePaint.paint.uShine.value = 0.4 + blink * 1.3
    this.mines.forEach((mesh, i) => {
      const mine = hazards.mines[i]
      mesh.visible = mine !== undefined
      if (!mine) return
      roadMatrix(mine.s, mine.x, 0, mesh.matrix)
      mesh.matrixWorldNeedsUpdate = true
      glow.light('ring', mine.s, mine.x, 3, 3, this.alarm, 0.5 + blink)
      glow.light('soft', mine.s, mine.x, 4, 4, this.alarm, 0.5 * blink)
    })
  }

  private updateBarrels({ hazards }: Race, time: number, glow: RoadGlow): void {
    const blink = 0.5 + 0.5 * Math.sin(time * 16)
    this.barrelPaint.paint.uShine.value = 0.7 + blink * 0.7
    this.barrels.forEach((mesh, i) => {
      const barrel = hazards.barrels[i]
      mesh.visible = barrel !== undefined
      if (!barrel) return
      const { s, x, vx, age, batted } = barrel
      // Bounces off the tailgate, and flies low once it is sent back.
      const lift = batted ? 0.55 : Math.max(0, Math.abs(Math.sin(age * 9)) * 0.7 * (1 - age * 1.4))
      roadMatrix(s, x, BARREL_RADIUS + lift, mesh.matrix)
      mesh.matrix.multiply(spinning.makeRotationY(-vx * 0.05)).multiply(spinning.makeRotationX((batted ? -34 : 26) * age))
      mesh.matrixWorldNeedsUpdate = true
      const tone = batted ? this.returned : this.alarm
      glow.shade(s, x, 1.5, 1.3, 0.7)
      glow.light('ring', s, x, 3.2, 3.2, tone, 0.7 + blink * 0.5)
      glow.light('smear', s + (batted ? -2.6 : 2.4), x, 1.5, 5, tone, 0.6)
    })
  }

  dispose(): void {
    for (const item of this.trash) item.dispose()
  }
}

/** The colour of the case, for the kinds that do not use the usual one. */
const CASES: Partial<Record<PickupKind, string>> = { nitro: '#1a6fd0', cell: '#3b2a33' }

function still(mesh: THREE.Mesh): THREE.Mesh {
  mesh.matrixAutoUpdate = false
  mesh.castShadow = true
  return mesh
}
