import * as THREE from 'three'
import { TAU } from '../sim/math'
import type { PickupKind } from '../sim/events'
import type { Race } from '../sim/race'
import { ADD_LIGHT, createPaintMaterial, type PaintMaterial } from './materials'
import { Modeler } from './modeling'
import { roadMatrix } from './ribbon'
import type { RoadGlow } from './road-glow'
import { drawCoil, drawWeapon, WEAPON_COLORS } from './weapon-model'

/** Colour code shared with the HUD: amber hits, green heals, blue is speed. */
export const PICKUP_COLORS: Record<PickupKind, string> = {
  hammer: '#ffb02e', chain: '#ffb02e', repair: '#45ff95', nitro: '#46d2ff',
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

function buildPickup(kind: PickupKind): THREE.BufferGeometry {
  const m = new Modeler()
  if (kind === 'repair') drawRepair(m)
  else if (kind === 'nitro') drawNitro(m)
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
void main() { gl_FragColor = vec4(uTone, pow(clamp(1.0 - vUp, 0.0, 1.0), 2.2) * vRim * vRim * uPower); }
`

/** Seen well before they can be reached, so there is time to steer for them. */
const SIGHT = 330
const MINES = 8

const spinning = new THREE.Matrix4()
const SCALE = new THREE.Vector3()

interface PickupView {
  model: THREE.Mesh
  beam: THREE.Mesh
}

/** Things lying on the road: crates to grab, mines to dodge. */
export class Props {
  readonly group = new THREE.Group()
  private readonly pickups: PickupView[]
  private readonly mines: THREE.Mesh[]
  private readonly minePaint: PaintMaterial
  private readonly tones: Record<PickupKind, THREE.Color>
  private readonly alarm = new THREE.Color('#ff3018')
  private readonly trash: Array<{ dispose: () => void }> = []

  constructor(kinds: readonly PickupKind[]) {
    const beamShape = new THREE.CylinderGeometry(0.62, 0.72, 7, 20, 1, true).translate(0, 3.5, 0)
    this.trash.push(beamShape)
    this.tones = Object.fromEntries(Object.entries(PICKUP_COLORS).map(([kind, hex]) => [kind, new THREE.Color(hex)])) as Props['tones']
    const make = (kind: PickupKind) => {
      const color = PICKUP_COLORS[kind]
      const parts = {
        geometry: buildPickup(kind),
        paint: createPaintMaterial([...WEAPON_COLORS, color, '#eef2f4', kind === 'nitro' ? '#1a6fd0' : '#24483a'], { motion: 0.12 }),
        beam: new THREE.ShaderMaterial({
          vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, side: THREE.DoubleSide,
          uniforms: { uTone: { value: this.tones[kind] }, uPower: { value: 0.75 } }, ...ADD_LIGHT,
        }),
      }
      this.trash.push(parts.geometry, parts.paint, parts.beam)
      return parts
    }
    const stock = { hammer: make('hammer'), chain: make('chain'), repair: make('repair'), nitro: make('nitro') }
    this.pickups = kinds.map((kind) => {
      const model = new THREE.Mesh(stock[kind].geometry, stock[kind].paint)
      const beam = new THREE.Mesh(beamShape, stock[kind].beam)
      model.castShadow = true
      this.group.add(model, beam)
      return { model, beam }
    })
    const mine = buildMine()
    this.minePaint = createPaintMaterial([...WEAPON_COLORS, '#ff3018', '#eef2f4', '#d9a520'], { motion: 0.12 })
    this.trash.push(mine, this.minePaint)
    this.mines = Array.from({ length: MINES }, () => new THREE.Mesh(mine, this.minePaint))
    this.group.add(...this.mines)
    for (const child of this.group.children) child.matrixAutoUpdate = false
  }

  /** `size` shrinks the pickups, so none of them floats in front of a takedown. */
  update(race: Race, s: number, time: number, glow: RoadGlow, size: number): void {
    race.pickups.forEach((pickup, i) => {
      const { model, beam } = this.pickups[i]
      const near = !pickup.taken && pickup.s > s - 12 && pickup.s < s + SIGHT && size > 0.02
      model.visible = near
      beam.visible = near
      if (!near) return
      roadMatrix(pickup.s, pickup.x, 1.12 + Math.sin(time * 2.6 + i) * 0.09, model.matrix)
      model.matrix.multiply(spinning.makeRotationY(time * 1.9 + i).scale(SCALE.setScalar(size)))
      roadMatrix(pickup.s, pickup.x, 0, beam.matrix).scale(SCALE)
      model.matrixWorldNeedsUpdate = true
      beam.matrixWorldNeedsUpdate = true
      const pulse = 0.75 + 0.25 * Math.sin(time * 5 + i)
      glow.light('ring', pickup.s, pickup.x, 2.5, 2.5, this.tones[pickup.kind], 0.85 * pulse * size)
    })
    const blink = 0.35 + 0.65 * Math.max(0, Math.sin(time * 14))
    this.minePaint.paint.uShine.value = 0.4 + blink * 1.3
    this.mines.forEach((mesh, i) => {
      const mine = race.mines[i]
      mesh.visible = mine !== undefined
      if (!mine) return
      roadMatrix(mine.s, mine.x, 0, mesh.matrix)
      mesh.matrixWorldNeedsUpdate = true
      glow.light('ring', mine.s, mine.x, 3, 3, this.alarm, 0.5 + blink)
      glow.light('soft', mine.s, mine.x, 4, 4, this.alarm, 0.5 * blink)
    })
  }

  dispose(): void {
    for (const item of this.trash) item.dispose()
  }
}
