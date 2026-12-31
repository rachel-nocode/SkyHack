import { useRef } from 'react'
import type { Game } from '../../play/game'
import { points } from '../format'
import { fill, useFrame, write } from '../hooks'

export function Score({ game }: { game: Game }) {
  const total = useRef<HTMLElement>(null)
  const chain = useRef<HTMLDivElement>(null)
  const times = useRef<HTMLElement>(null)
  const shown = useRef(0)
  useFrame(game, (dt) => {
    const { points: goal, race: { score } } = game
    // Counts up quickly instead of jumping, so points feel earned.
    shown.current = goal < shown.current ? goal : Math.min(goal, shown.current + Math.max(60, (goal - shown.current) * 9) * dt)
    write(total.current, points(shown.current))
    write(times.current, `×${score.multiplier}`)
    fill(chain.current, score.heat)
    chain.current?.classList.toggle('on', score.multiplier > 1)
  })
  return (
    <div className="score">
      <strong ref={total}>0</strong>
      <div className="chain" ref={chain}><em ref={times}>×1</em><i /></div>
    </div>
  )
}
