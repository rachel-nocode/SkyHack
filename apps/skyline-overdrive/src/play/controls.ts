import type { RaceInput } from '../sim/race'
import { clamp, clamp01 } from '../sim/math'

export type Device = 'keys' | 'pad' | 'touch'
/** Buttons that work the menus, whatever they came from. */
export type MenuKey = 'confirm' | 'back' | 'left' | 'right' | 'up' | 'down'
/** The two that also stop a race: Escape on a keyboard, Start on a gamepad. */
export type SystemKey = 'escape' | 'start'
/** Buttons that do their job once, however long they are held down. */
export type TapAction = 'strike' | 'kick' | 'overdrive'

const HOLD: Record<string, 'left' | 'right' | 'nitro' | 'brake'> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'nitro', ArrowUp: 'nitro', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyS: 'brake', ArrowDown: 'brake',
}
const TAP: Record<string, TapAction> = {
  Space: 'strike', KeyJ: 'strike', KeyK: 'kick', KeyE: 'kick', KeyL: 'kick', KeyQ: 'overdrive', KeyF: 'overdrive',
}
const MENU: Record<string, MenuKey | SystemKey> = {
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Escape: 'escape', KeyP: 'escape',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
}

/** Standard gamepad layout. */
const PAD = {
  south: 0, east: 1, west: 2, north: 3, leftBumper: 4, rightBumper: 5, leftTrigger: 6, rightTrigger: 7,
  start: 9, up: 12, down: 13, left: 14, right: 15,
} as const
const DEAD_ZONE = 0.16
/** Phones only allow sound from the end of a tap, not the start of one. */
const TAP_ENDS = ['pointerup', 'touchend', 'click'] as const

/** What someone is probably holding, before they have touched anything. */
export const likelyDevice = (): Device => (window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys')

const isTap = (name: string): name is TapAction => name === 'strike' || name === 'kick' || name === 'overdrive'

/** Keyboard, gamepad, touch and a cheering crowd, all turned into the same handful of numbers. */
export class Controls {
  device = likelyDevice()
  onMenu: (key: MenuKey | SystemKey) => void = () => {}
  onDevice: (device: Device) => void = () => {}
  /** Any deliberate press at all. Used to switch sound on and to tell that someone is there. */
  onTouch: () => void = () => {}

  private readonly held = new Set<string>()
  private readonly tapped = new Set<TapAction>()
  private padBefore = new Set<string>()
  private steer = 0
  /** How loud the crowd is, from 0 to 1. Fades by itself, in case nobody says that it went quiet. */
  private cheer = 0
  /** What the on-screen stick and buttons are doing. */
  private readonly touch = { steer: 0, nitro: false, brake: false }
  private typing = false
  private padsAllowed = true

  constructor() {
    window.addEventListener('keydown', this.keyDown)
    window.addEventListener('keyup', this.keyUp)
    window.addEventListener('blur', this.release)
    window.addEventListener('pointerdown', this.pointerDown)
    TAP_ENDS.forEach((type) => window.addEventListener(type, this.tapEnd))
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyDown)
    window.removeEventListener('keyup', this.keyUp)
    window.removeEventListener('blur', this.release)
    window.removeEventListener('pointerdown', this.pointerDown)
    TAP_ENDS.forEach((type) => window.removeEventListener(type, this.tapEnd))
  }

  /** The on-screen stick: how far it is pushed sideways, and whether it is pulled down. */
  thumb(steer: number, brake: boolean): void {
    this.touch.steer = steer
    this.touch.brake = brake
  }

  holdNitro(on: boolean): void {
    this.touch.nitro = on
  }

  /** While a name is being typed, letter keys are letters. */
  setTyping(typing: boolean): void {
    this.typing = typing
  }

  press(action: TapAction): void {
    this.tapped.add(action)
  }

  /** The crowd at the big screen was heard, from 0 for nothing special to 1 for a roar. */
  hear(loudness: number): void {
    this.cheer = clamp01(loudness)
  }

  use(device: Device): void {
    if (device === this.device) return
    this.device = device
    this.onDevice(device)
  }

  /** Call once a frame. Taps are handed over once, then forgotten. */
  read(dt: number): RaceInput {
    const { held, touch, tapped, cheer } = this
    const pad = this.readPad()
    const keys = Number(held.has('right')) - Number(held.has('left'))
    // Keys are all or nothing, so they ease in. A stick already says exactly what it means.
    const rate = keys === 0 ? 14 : 9
    this.steer += clamp(keys - this.steer, -rate * dt, rate * dt)
    const input: RaceInput = {
      steer: clamp(this.steer + touch.steer + pad.steer, -1, 1),
      nitro: held.has('nitro') || touch.nitro || pad.nitro,
      brake: held.has('brake') || touch.brake || pad.brake,
      strike: tapped.has('strike'),
      kick: tapped.has('kick'),
      overdrive: tapped.has('overdrive'),
      cheer,
    }
    tapped.clear()
    this.cheer = Math.max(0, cheer - dt)
    return input
  }

  private pads(): Gamepad[] {
    if (!this.padsAllowed) return []
    try {
      return (navigator.getGamepads?.() ?? []).filter((pad) => pad?.connected) as Gamepad[]
    } catch {
      // A page inside another page can be refused gamepads. Asking again every frame will not help.
      this.padsAllowed = false
      return []
    }
  }

  private readPad(): { steer: number; nitro: boolean; brake: boolean } {
    const pad = this.pads().find((candidate) => candidate.mapping === 'standard')
    if (!pad) return { steer: 0, nitro: false, brake: false }
    const down = (button: number) => pad.buttons[button]?.pressed ?? false
    const stick = pad.axes[0] ?? 0
    const now = new Set<string>()
    const mark = (name: string, on: boolean) => on && now.add(name)
    mark('strike', down(PAD.west) || down(PAD.east))
    mark('kick', down(PAD.south) || down(PAD.north))
    mark('overdrive', down(PAD.leftBumper) || down(PAD.rightBumper))
    mark('confirm', down(PAD.south))
    mark('start', down(PAD.start))
    mark('back', down(PAD.east))
    mark('left', down(PAD.left) || stick < -0.6)
    mark('right', down(PAD.right) || stick > 0.6)
    mark('up', down(PAD.up) || (pad.axes[1] ?? 0) < -0.6)
    mark('down', down(PAD.down) || (pad.axes[1] ?? 0) > 0.6)
    for (const name of now) {
      if (this.padBefore.has(name)) continue
      this.use('pad')
      this.onTouch()
      if (isTap(name)) this.press(name)
      else this.onMenu(name as MenuKey | SystemKey)
    }
    this.padBefore = now
    const past = Math.abs(stick) > DEAD_ZONE ? (stick - Math.sign(stick) * DEAD_ZONE) / (1 - DEAD_ZONE) : 0
    const cross = Number(down(PAD.right)) - Number(down(PAD.left))
    return { steer: clamp(past + cross, -1, 1), nitro: down(PAD.rightTrigger), brake: down(PAD.leftTrigger) }
  }

  /** Shakes the gamepad or the phone. */
  rumble(strength: number, milliseconds: number): void {
    if (this.device === 'touch') {
      navigator.vibrate?.(Math.round(milliseconds * Math.min(1, strength + 0.2)))
      return
    }
    if (this.device !== 'pad') return
    const [pad] = this.pads()
    void pad?.vibrationActuator?.playEffect?.('dual-rumble', {
      duration: milliseconds, strongMagnitude: clamp(strength, 0, 1), weakMagnitude: clamp(strength * 0.7, 0, 1),
    })
  }

  private readonly pointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') this.use('touch')
    else if (this.device === 'touch') this.use('keys')
    this.onTouch()
  }

  private readonly tapEnd = (): void => this.onTouch()

  private readonly keyDown = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    this.onTouch()
    if (this.typing && event.code.startsWith('Key')) return
    const hold = HOLD[event.code]
    const tap = TAP[event.code]
    const menu = MENU[event.code]
    if (!hold && !tap && !menu) return
    // Stops the page scrolling, and stops Space from pressing whichever button has focus.
    event.preventDefault()
    this.use('keys')
    if (hold) this.held.add(hold)
    if (event.repeat) return
    if (tap) this.press(tap)
    if (menu) this.onMenu(menu)
  }

  private readonly keyUp = (event: KeyboardEvent): void => {
    const hold = HOLD[event.code]
    if (!hold) return
    this.held.delete(hold)
  }

  private readonly release = (): void => {
    this.held.clear()
    Object.assign(this.touch, { steer: 0, nitro: false, brake: false })
  }
}
