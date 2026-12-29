import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import type { RaceEvent } from '../sim/events'
import type { MenuKey } from '../play/controls'
import type { Game, GameState } from '../play/game'

/** The parts of the game that change what is on screen, but not sixty times a second. */
export function useGameState(game: Game): GameState {
  return useSyncExternalStore((changed) => game.changes.listen(changed), () => game.state)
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

/** Arrow keys, Enter and Escape, or the same buttons on a gamepad. */
export function useMenu(game: Game, handle: (key: MenuKey) => void): void {
  const onKey = useEffectEvent(handle)
  useEffect(() => game.menu.listen((key) => onKey(key)), [game])
}

/** Writes text only when it changed, because touching the page costs time. */
export function write(element: Element | null, text: string): void {
  if (element && element.textContent !== text) element.textContent = text
}

/** Sets how full a bar is, from 0 to 1. */
export function fill(element: HTMLElement | null, level: number): void {
  element?.style.setProperty('--level', level.toFixed(3))
}
