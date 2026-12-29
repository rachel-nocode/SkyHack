import { useEffect, useEffectEvent, useState } from 'react'
import type { Game } from '../play/game'
import { secondsToRead, type Page } from '../play/story'

/** The next line comes up a little before the last one has been read. */
const OVERLAP = 0.62

/**
 * Brings the lines of a page up one after the other, at reading speed, and turns the page when it is time.
 * No more than `allowed` of them show, for as long as the picture is not ready for the rest.
 * `hurry` shows everything at once, and then turns the page.
 */
export function useTelling(game: Game, { lines, stay }: Page, allowed: number, onDone: () => void): { shown: number; hurry: () => void } {
  const [due, setDue] = useState(1)
  const shown = Math.min(due, allowed)
  const told = shown === lines.length
  const next = useEffectEvent(() => (told ? onDone() : setDue(shown + 1)))
  useEffect(() => {
    if (shown === 0) return
    const line = lines[shown - 1]
    if (line.who) game.sound.play('radioOn')
    const seconds = secondsToRead(line)
    const timer = window.setTimeout(() => next(), (told ? seconds + stay : seconds * OVERLAP) * 1000)
    return () => window.clearTimeout(timer)
  }, [game, lines, stay, shown, told])
  return { shown, hurry: told ? onDone : () => setDue(lines.length) }
}
