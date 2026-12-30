import { useEffect, useEffectEvent, useState } from 'react'
import type { Game } from '../play/game'
import { isTag, LETTERS, TAG_LENGTH } from '../play/tag'
import { useGameState, useMenu } from './hooks'

const step = (letter: string, by: number) => LETTERS[(LETTERS.indexOf(letter) + by + LETTERS.length) % LETTERS.length]

interface Props {
  game: Game
  /** People are still hammering the strike button when the race ends, so this starts off ignoring them. */
  awake: boolean
  onDone: (tag: string) => void
  onSkip: () => void
}

/** Three letters, the way arcades have always done it. Type them, dial them in, or tap them. */
export function TagEntry({ game, awake, onDone, onSkip }: Props) {
  const { device } = useGameState(game)
  const [letters, setLetters] = useState<string[]>(() => Array(TAG_LENGTH).fill('A'))
  const [at, setAt] = useState(0)

  const put = (letter: string, slot = at) => {
    setLetters((current) => current.map((old, i) => (i === slot ? letter : old)))
    game.sound.play('uiMove')
  }
  const type = (letter: string) => {
    put(letter)
    setAt(Math.min(TAG_LENGTH, at + 1))
  }
  const finish = () => {
    const tag = letters.join('')
    game.sound.play('uiConfirm')
    onDone(isTag(tag) ? tag : 'AAA')
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!awake || event.metaKey || event.ctrlKey || event.altKey) return
    const letter = event.key.toUpperCase()
    if (letter.length === 1 && LETTERS.includes(letter) && at < TAG_LENGTH) type(letter)
    else if (event.key === 'Backspace') setAt(Math.max(0, at - 1))
  })
  useEffect(() => {
    game.controls.setTyping(true)
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener('keydown', listener)
    return () => {
      game.controls.setTyping(false)
      window.removeEventListener('keydown', listener)
    }
  }, [game])

  useMenu(game, (key) => {
    if (!awake) return
    const slot = Math.min(at, TAG_LENGTH - 1)
    if (key === 'left') setAt(Math.max(0, slot - 1))
    else if (key === 'right') setAt(Math.min(TAG_LENGTH, at + 1))
    else if (key === 'up') put(step(letters[slot], -1), slot)
    else if (key === 'down') put(step(letters[slot], 1), slot)
    else if (key === 'back') onSkip()
    else if (at < TAG_LENGTH && device === 'pad') setAt(at + 1)
    else finish()
  })

  return (
    <div className="tag-entry" inert={!awake}>
      <p>Sign the board</p>
      <div className="tag-letters">
        {letters.map((letter, i) => (
          <button key={i} type="button" className={i === at ? 'on' : ''} onClick={() => setAt(i)} aria-label={`Letter ${i + 1}: ${letter}`}>{letter}</button>
        ))}
        <button type="button" className={at === TAG_LENGTH ? 'button' : 'button plain'} onClick={finish}>Save</button>
      </div>
      {device === 'touch' && (
        <div className="letter-pad">
          {[...LETTERS].map((letter) => <button key={letter} type="button" onClick={() => at < TAG_LENGTH && type(letter)}>{letter}</button>)}
        </div>
      )}
    </div>
  )
}
