import { useState } from 'react'
import type { Game } from '../play/game'
import { useMenu } from './hooks'

export interface Choice {
  label: string
  act: () => void
}

/** The ways on, at the end of a slip. Works with a mouse, a thumb, arrow keys or a gamepad. */
export function MenuList({ game, choices, onBack }: { game: Game; choices: readonly Choice[]; onBack?: () => void }) {
  const [chosen, setChosen] = useState(0)
  const move = (by: number) => {
    setChosen((current) => (current + by + choices.length) % choices.length)
    game.sound.play('uiMove')
  }
  useMenu(game, (key) => {
    if (key === 'down' || key === 'right') move(1)
    else if (key === 'up' || key === 'left') move(-1)
    else if (key === 'confirm') choices[chosen].act()
    else onBack?.()
  })
  return (
    <div className="menu-list">
      {choices.map(({ label, act }, i) => (
        <button key={label} type="button" className={i === chosen ? 'button lit' : 'button'} onPointerEnter={() => setChosen(i)} onFocus={() => setChosen(i)} onClick={act}>
          {label}
        </button>
      ))}
    </div>
  )
}
