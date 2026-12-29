import { useEffect, useState } from 'react'
import type { Game } from '../play/game'
import { secondsToRead, type Line } from '../play/story'

/** The next line comes up a little before the last one has been read. */
const OVERLAP = 0.62

/** Brings lines up one after the other, at reading speed. `hurry` shows the rest at once. */
export function useTelling(game: Game, lines: readonly Line[]): { shown: number; told: boolean; hurry: () => void } {
  const [shown, setShown] = useState(1)
  const told = shown >= lines.length
  useEffect(() => {
    if (lines[shown - 1].who) game.sound.play('radioOn')
    if (told) return
    const timer = window.setTimeout(() => setShown(shown + 1), secondsToRead(lines[shown - 1]) * OVERLAP * 1000)
    return () => window.clearTimeout(timer)
  }, [game, lines, shown, told])
  return { shown, told, hurry: () => setShown(lines.length) }
}
