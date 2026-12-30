import { useRef, type PointerEvent } from 'react'
import type { Game } from '../../play/game'
import { clamp } from '../../sim/math'
import { fill, useFrame } from '../hooks'
import { Icon } from '../icons'
import { useOverdrive } from './use-overdrive'

/** Pixels of thumb travel for full lock. */
const REACH = 58
const BRAKE_AFTER = 46

/** Left thumb steers from wherever it lands. Right thumb has four big buttons. */
export function TouchControls({ game }: { game: Game }) {
  const { controls } = game
  const stick = useRef<HTMLDivElement>(null)
  const nitro = useRef<HTMLButtonElement>(null)
  const overdrive = useOverdrive<HTMLButtonElement>(game)
  const thumb = useRef<{ id: number; x: number; y: number } | null>(null)
  useFrame(game, () => fill(nitro.current, game.race.nitro))

  const grab = (event: PointerEvent<HTMLElement>) => {
    if (thumb.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    thumb.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    if (!stick.current) return
    stick.current.style.translate = `${event.clientX}px ${event.clientY}px`
    stick.current.classList.add('on')
  }
  const move = (event: PointerEvent) => {
    const { current } = thumb
    if (!current || current.id !== event.pointerId) return
    const pull = clamp((event.clientX - current.x) / REACH, -1, 1)
    const braking = event.clientY - current.y > BRAKE_AFTER
    controls.thumb(Math.sign(pull) * Math.abs(pull) ** 1.25, braking)
    // The anchor trails a thumb that wanders too far, so turning back is instant.
    const over = event.clientX - current.x - pull * REACH
    current.x += over
    stick.current?.style.setProperty('--pull', pull.toFixed(3))
    stick.current?.classList.toggle('braking', braking)
  }
  const release = (event: PointerEvent) => {
    if (thumb.current?.id !== event.pointerId) return
    thumb.current = null
    controls.thumb(0, false)
    stick.current?.style.setProperty('--pull', '0')
    stick.current?.classList.remove('on', 'braking')
  }
  const hold = (on: boolean) => (event: PointerEvent<HTMLElement>) => {
    if (on) event.currentTarget.setPointerCapture(event.pointerId)
    controls.holdNitro(on)
  }

  return (
    <div className="touch">
      <div className="steer-zone" onPointerDown={grab} onPointerMove={move} onPointerUp={release} onPointerCancel={release} />
      <div className="stick" ref={stick}><i /></div>
      <div className="steer-hint" aria-hidden="true">Steer</div>
      <button type="button" className="pad pad-strike" onPointerDown={() => controls.press('strike')}><Icon name="pipe" />Strike</button>
      <button type="button" className="pad pad-kick" onPointerDown={() => controls.press('kick')}><Icon name="kick" />Kick</button>
      <button type="button" className="pad ring pad-nitro" ref={nitro} onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)}>
        <Icon name="nitro" />Nitro
      </button>
      <button type="button" className="overdrive pad ring pad-overdrive" aria-label="Overdrive" ref={overdrive} onPointerDown={() => controls.press('overdrive')}><Icon name="flame" /></button>
      <button type="button" className="pad-pause" aria-label="Pause" onClick={() => game.pause(true)}><Icon name="pause" /></button>
    </div>
  )
}
