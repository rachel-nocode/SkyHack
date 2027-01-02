import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import type { RaceEvent } from '../sim/events'
import type { MenuKey } from '../play/controls'
import type { Game, GameState } from '../play/game'
import type { Line } from '../play/story'

/** A quick bounce for a number that went up. */
export const POP: Keyframe[] = [{ transform: 'scale(1.28)' }, { transform: 'scale(0.96)', offset: 0.6 }, { transform: 'scale(1)' }]

const NEVER = () => () => {}

/** The parts of the game that change what is on screen, but not sixty times a second. There are none until it has loaded. */
export function useGameState(game: Game): GameState
export function useGameState(game: Game | null): GameState | null
export function useGameState(game: Game | null): GameState | null {
  return useSyncExternalStore(game ? (changed) => game.changes.listen(changed) : NEVER, () => game?.state ?? null)
}

/** What somebody is saying over the radio right now. */
export function useRadio({ radio }: Game): Line | null {
  return useSyncExternalStore((changed) => radio.changes.listen(changed), () => radio.line)
}

/**
 * Runs after every frame. Anything that moves all the time is written straight to the page here,
 * so React has nothing to do while the race is on.
 */
export function useFrame(game: Game, paint: (dt: number) => void): void {
  const onFrame = useEffectEvent(paint)
  useEffect(() => game.frames.listen((dt) => onFrame(dt)), [game])
}

export function useRaceEvent(game: Game, handle: (event: RaceEvent) => void): void {
  const onEvent = useEffectEvent(handle)
  useEffect(() => game.events.listen((event) => onEvent(event)), [game])
}

/** Arrow keys, Enter and Escape, or the same buttons on a gamepad. Until the game is here to listen to all of them, Enter has to do. */
export function useMenu(game: Game | null, handle: (key: MenuKey) => void): void {
  const onKey = useEffectEvent(handle)
  useEffect(() => {
    if (game) return game.menu.listen((key) => onKey(key))
    const early = ({ key }: KeyboardEvent) => {
      if (key === 'Enter') onKey('confirm')
    }
    window.addEventListener('keydown', early)
    return () => window.removeEventListener('keydown', early)
  }, [game])
}

/** Keeps the computer's screens on while this one shows. For a screen that nobody touches, because a computer that feels alone goes dark. */
export function useScreenOn(): void {
  useEffect(() => {
    let held: Promise<WakeLockSentinel | undefined> | undefined
    // The browser lets go when the page is hidden, so this has to ask again when it comes back. Some devices always say no.
    const hold = () => {
      if (!document.hidden) held = navigator.wakeLock?.request('screen').catch(() => undefined)
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      document.removeEventListener('visibilitychange', hold)
      void held?.then((lock) => lock?.release())
    }
  }, [])
}

/** Writes text only when it changed, because touching the page costs time. */
export function write(element: Element | null, text: string): void {
  if (element && element.textContent !== text) element.textContent = text
}

/** Sets how full a bar is, from 0 to 1. */
export function fill(element: HTMLElement | null, level: number): void {
  element?.style.setProperty('--level', level.toFixed(3))
}
