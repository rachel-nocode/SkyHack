import * as THREE from 'three'
import { POWER_ICONS, toneOf } from '../power-icons'
import type { Delivery } from '../sim/delivery'
import { damp, smoothstep } from '../sim/math'
import { middleOf, wayAt, WAYS, type PowerId } from '../sim/powers'
import type { Race } from '../sim/race'
import { air, AIR_FUNCTIONS, AIR_UNIFORMS, darkness } from './atmosphere'
import { ADD_LIGHT } from './materials'
import { SIGN } from './places/toll-gates'
import { roadMatrix } from './ribbon'
import type { RoadGlow } from './road-glow'

/** The neon signs over the three ways through a gate, and the light under them. Whoever rides through one takes its power along. */

/** The card a sign is drawn on is this many times as wide as the sign, to leave room for the glow. */
const CARD = 1.72
/** Half the height of the sign, and half the width of the drawing in it, where the card reaches from -1 to 1. */
const FLAT = 1 / CARD
const DRAWING = 0.37
/** Every drawing gets a square this many pixels wide. */
const PIXELS = 128
/** The square shows this much of the card, from -REACH to REACH, and light from a stroke ends this far away from it. */
const REACH = 0.52
const FADES = REACH - DRAWING - 0.01
/** In how many rings that light is painted, from the outside in. */
const RINGS = 48

/** The light that falls from the sign to the road, as wide as the sign at the top and as wide as the way at the bottom. */
const CURTAIN = { width: 5.3, height: SIGN.low + SIGN.high / 2 } as const
const NARROWS = (SIGN.high * 1.08) / CURTAIN.width
/** Arrows on the road that lead to the gate: how many for each way, and how many metres apart. They fade right in front of the bike. */
const ARROWS = { count: 8, every: 15, fade: [3, 20] } as const
/** Seconds between one sign lighting up and the next, and how the gas in it catches: until when it burns this hard. */
const ONE_BY_ONE = 0.16
const CATCHES = [[0.05, 1], [0.12, 0.06], [0.17, 1.2], [0.25, 0.14], [0.3, 1.3]] as const
/** Seconds that a sign takes to go off once somebody rode through it, and the others to go out. */
const GOES_OFF = 0.45
const GOES_OUT = 0.3

const VERTEX = /* glsl */ `
varying vec2 vCard;
varying vec3 vWorld;
void main() {
  vCard = uv * 2.0 - 1.0;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * (viewMatrix * world);
}
`

const LIGHT = /* glsl */ `
${AIR_UNIFORMS}
${AIR_FUNCTIONS}
uniform vec3 uTone;
uniform float uPower;
varying vec2 vCard;
varying vec3 vWorld;
/** A soft line of light: 1 in the middle, and gone a little further out. */
float ridge(float off) { return exp(-off * off); }
/** Lights carry further through the haze than anything else. */
vec4 shine(vec3 light, float cover) {
  float clear = exp(-hazeTo(vWorld, cameraPosition, length(vWorld - cameraPosition)) * 0.35);
  return vec4(light * uPower * clear, cover * clear);
}
`

const SIGN_FRAGMENT = /* glsl */ `
${LIGHT}
uniform sampler2D uDrawings;
uniform float uWhich;
/** How far a point is from the edge of a six-sided sign, this far from its middle to a flat side. Inside is negative. */
float sixSided(vec2 p, float flat_) {
  const vec3 k = vec3(-0.8660254, 0.5, 0.5773503);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * flat_, k.z * flat_), flat_);
  return length(p) * sign(p.y);
}
void main() {
  float edge = sixSided(vCard, ${(FLAT - 0.06).toFixed(4)}) - 0.06;
  // Never thinner than a few pixels. Far away all of it runs together into one light.
  float thin = max(0.021, length(vWorld - cameraPosition) * uPixel * ${(1.7 / (SIGN.high * CARD * 0.5)).toFixed(4)});
  vec2 spot = clamp(vCard * ${(0.5 / REACH).toFixed(4)} + 0.5, 0.0, 1.0);
  float away = (1.0 - texture2D(uDrawings, vec2((uWhich + spot.x) / ${WAYS.length.toFixed(1)}, spot.y)).r) * ${FADES.toFixed(4)};
  float stroke = ridge(away / thin);
  float ring = ridge(edge / thin) + 0.4 * ridge((edge + 0.085) / (thin * 0.7));
  float inside = 1.0 - smoothstep(-0.012, 0.012, edge);
  float halo = exp(-max(edge, 0.0) * 6.5) * (1.0 - smoothstep(0.72, 1.0, max(abs(vCard.x), abs(vCard.y))));
  // Far away the white in the tubes would wash out their color.
  float crisp = 0.021 / thin;
  // What the tubes throw on the plate behind them
  float plate = 0.1 + 0.55 * exp(-away * 15.0) + 0.35 * exp(min(edge, 0.0) * 9.0);
  vec3 c = uTone * mix(halo * 0.34, plate, inside);
  c += (uTone * 2.4 + 0.3 * crisp) * (ring + stroke * 1.2) * mix(0.55, 1.0, crisp);
  c += 1.5 * crisp * ridge(away / (thin * 0.5));
  gl_FragColor = shine(c, inside * 0.72);
}
`

const CURTAIN_FRAGMENT = /* glsl */ `
${LIGHT}
uniform float uWhich;
void main() {
  float up = clamp(vCard.y * 0.5 + 0.5, 0.0, 1.0);
  float side = abs(vCard.x) / mix(1.0, ${NARROWS.toFixed(3)}, up);
  // Dust drifts down through it.
  float dust = texture2D(uNoise, vec2(vCard.x * 0.2 + uWhich * 0.37, up * 0.11 + uTime * 0.045)).a;
  float sheet = (1.0 - smoothstep(0.55, 1.0, side)) * (0.3 + 0.9 * up * up) * (0.45 + 1.2 * dust * dust);
  float rim = exp(-pow(abs(side - 0.9) * 13.0, 2.0)) * (0.3 + 0.7 * up);
  // It is gone before the camera gets there.
  float near = smoothstep(3.0, 11.0, length(vWorld - cameraPosition));
  gl_FragColor = shine((uTone + 0.06) * (sheet + rim * 0.5) * near, 0.0);
}
`

interface LightMaterial extends THREE.ShaderMaterial {
  uniforms: typeof air & { uTone: { value: THREE.Color }; uPower: { value: number }; uDrawings: { value: THREE.Texture }; uWhich: { value: number } }
}

interface Sign {
  card: THREE.Mesh<THREE.PlaneGeometry, LightMaterial>
  curtain: THREE.Mesh<THREE.PlaneGeometry, LightMaterial>
  tone: THREE.Color
  /** From 0 to 1, how much it is the one the player would take right now. */
  wanted: number
}

export class PowerSigns {
  readonly group = new THREE.Group()
  private readonly canvas = document.createElement('canvas')
  private readonly drawings: THREE.CanvasTexture
  private readonly cardShape = new THREE.PlaneGeometry(SIGN.high * CARD, SIGN.high * CARD)
  private readonly curtainShape = new THREE.PlaneGeometry(CURTAIN.width, CURTAIN.height)
  private readonly signs: readonly Sign[]
  /** Seconds since they lit up, and since somebody rode through one. */
  private lit = 0
  private gone = 0

  constructor() {
    Object.assign(this.canvas, { width: PIXELS * WAYS.length, height: PIXELS })
    this.drawings = new THREE.CanvasTexture(this.canvas)
    this.drawings.generateMipmaps = false
    this.drawings.minFilter = THREE.LinearFilter
    this.signs = WAYS.map((_, way) => ({
      card: this.piece(this.cardShape, SIGN_FRAGMENT, way, 9), curtain: this.piece(this.curtainShape, CURTAIN_FRAGMENT, way, 8), tone: new THREE.Color(), wanted: 0,
    }))
    this.group.visible = false
  }

  private piece(shape: THREE.PlaneGeometry, fragmentShader: string, way: number, order: number): Sign['card'] {
    const uniforms = { ...air, uTone: { value: new THREE.Color() }, uPower: { value: 0 }, uDrawings: { value: this.drawings }, uWhich: { value: way } }
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader, uniforms, side: THREE.DoubleSide, ...ADD_LIGHT, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }) as LightMaterial
    const mesh = new THREE.Mesh(shape, material)
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = order
    this.group.add(mesh)
    return mesh
  }

  /** Paints whatever waits at the end of this road. */
  lay({ goal, track }: Race): void {
    this.lit = 0
    this.gone = 0
    this.group.visible = false
    if (goal.kind !== 'delivery' || goal.offer.length === 0) return
    const { length } = track.course
    goal.offer.forEach((id, way) => {
      const { card, curtain, tone } = this.signs[way]
      const x = middleOf(way)
      roadMatrix(length, x, 0, card.matrix, true).multiply(AT.makeTranslation(0, SIGN.low + SIGN.high / 2, SIGN.out + 0.14))
      roadMatrix(length, x, 0, curtain.matrix, true).multiply(AT.makeTranslation(0, CURTAIN.height / 2, SIGN.out))
      card.matrixWorldNeedsUpdate = curtain.matrixWorldNeedsUpdate = true
      tone.set(toneOf(id))
      for (const { material } of [card, curtain]) material.uniforms.uTone.value.copy(tone)
    })
    this.paint(goal.offer)
  }

  /** The closer to a stroke, the lighter: so the card always knows how far away the nearest tube is. */
  private paint(offer: readonly PowerId[]): void {
    const ctx = this.canvas.getContext('2d')!
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    const scale = (PIXELS * DRAWING) / REACH / 24
    offer.forEach((id, way) => {
      ctx.setTransform(scale, 0, 0, scale, PIXELS * (way + 0.5) - 12 * scale, PIXELS / 2 - 12 * scale)
      Object.assign(ctx, { lineCap: 'round', lineJoin: 'round' })
      const path = new Path2D(POWER_ICONS[id].join(''))
      for (let ring = 1; ring <= RINGS; ring += 1) {
        const level = Math.round((ring / RINGS) * 255)
        ctx.strokeStyle = `rgb(${level} ${level} ${level})`
        ctx.lineWidth = Math.max(0.01, (1 - ring / RINGS) * FADES * 2 * (12 / DRAWING))
        ctx.stroke(path)
      }
    })
    ctx.resetTransform()
    this.drawings.needsUpdate = true
  }

  /** `dt` is race time. */
  update(race: Race, glow: RoadGlow, dt: number): void {
    const { goal } = race
    if (goal.kind !== 'delivery' || !goal.offering) return
    this.lit += dt
    if (goal.picked) this.gone += dt
    this.group.visible = this.gone < GOES_OFF
    if (!this.group.visible) return
    // By day the sun is strong, and the lights have to be stronger.
    const strong = 1.5 - 0.5 * darkness(0.8)
    this.signs.forEach((sign, way) => this.burn(sign, way, race, goal, strong, glow, dt))
  }

  private burn(sign: Sign, way: number, race: Race, goal: Delivery, strong: number, glow: RoadGlow, dt: number): void {
    const { card, curtain, tone } = sign
    const mine = goal.picked ? goal.offer[way] === goal.picked : wayAt(race.player.x) === way
    sign.wanted = damp(sign.wanted, mine ? 1 : 0, 14, dt)
    const bursts = goal.picked && mine ? this.gone / GOES_OFF : 0
    const left = !goal.picked ? 1 : mine ? (1 - bursts) ** 2 * 3.2 : Math.max(0, 1 - this.gone / GOES_OUT) * (this.gone * 21 % 1 > 0.5 ? 1 : 0.15)
    const on = caught(this.lit - way * ONE_BY_ONE) * left * strong
    card.material.uniforms.uPower.value = on * (0.5 + 0.85 * sign.wanted)
    curtain.material.uniforms.uPower.value = on * (0.1 + 0.8 * sign.wanted)
    card.scale.setScalar(1 + bursts * 0.5)
    if (!goal.picked) this.lightRoad(race, way, tone, on, sign.wanted, glow)
  }

  /** A pool of light under the sign, and arrows that lead to it. */
  private lightRoad({ player, track, time }: Race, way: number, tone: THREE.Color, on: number, wanted: number, glow: RoadGlow): void {
    const { length } = track.course
    const x = middleOf(way)
    glow.light('soft', length - 1, x, 6.5, 9, tone, on * (0.3 + 1.1 * wanted))
    glow.light('smear', length + 9, x, 4.6, 26, tone, on * (0.1 + 0.5 * wanted))
    for (let i = 0; i < ARROWS.count; i += 1) {
      const s = length - 9 - i * ARROWS.every
      const near = smoothstep(...ARROWS.fade, s - player.s)
      if (near === 0) break
      // Light runs along them, towards the gate.
      const wave = ((time * 1.9 + i / ARROWS.count) % 1) ** 2
      glow.light('arrow', s, x, 2.7, 8.5, tone, on * near * (0.3 + 2.2 * wanted) * (0.45 + 1.1 * wave))
    }
  }

  dispose(): void {
    this.drawings.dispose()
    this.cardShape.dispose()
    this.curtainShape.dispose()
    for (const { card, curtain } of this.signs) for (const { material } of [card, curtain]) material.dispose()
  }
}

/** How hard a sign burns, this many seconds after it was switched on. */
const caught = (seconds: number): number => (seconds < 0 ? 0 : CATCHES.find(([until]) => seconds < until)?.[1] ?? 1)

const AT = new THREE.Matrix4()
