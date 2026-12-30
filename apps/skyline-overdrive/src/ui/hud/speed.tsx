import { useRef } from 'react'
import type { Game } from '../../play/game'
import { MPH } from '../../sim/race'
import { fill, useFrame, useRaceEvent, write } from '../hooks'

export function Speed({ game }: { game: Game }) {
  const speed = useRef<HTMLElement>(null)
  const nitro = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  useFrame(game, () => {
    const { race } = game
    write(speed.current, String(Math.round(race.player.v * MPH)))
    fill(nitro.current, race.nitro)
    root.current?.classList.toggle('burning', race.boosting)
    root.current?.classList.toggle('blazing', race.overdrive.on)
  })
  useRaceEvent(game, (event) => {
    if (event.type === 'empty') nitro.current?.animate([{ opacity: 0.2 }, { opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], { duration: 320 })
  })
  return (
    <div className="speed" ref={root}>
      <p><strong ref={speed}>0</strong><small>mph</small></p>
      <div className="bar nitro" ref={nitro}><i /><b /></div>
    </div>
  )
}
