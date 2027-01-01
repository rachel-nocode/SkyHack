import { useRef, useState } from 'react'
import type { Game } from '../../play/game'
import { clamp01 } from '../../sim/math'
import { WEAPONS } from '../../sim/moves'
import { PLAYER_ID } from '../../sim/race'
import { fill, POP, useFrame, useRaceEvent, write } from '../hooks'
import { Icon, PowerIcon } from '../icons'

/** The rider's health, what they are holding, and what they picked at the gates. */
export function Armour({ game }: { game: Game }) {
  const [powers, setPowers] = useState(game.race.powers.owned)
  const root = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const weapon = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLSpanElement>(null)
  const uses = useRef<HTMLSpanElement>(null)
  useFrame(game, () => {
    const { player, powers: { owned } } = game.race
    if (owned !== powers) setPowers(owned)
    const level = clamp01(player.health / player.maxHealth)
    fill(bar.current, level)
    root.current?.classList.toggle('low', level < 0.3)
    write(name.current, WEAPONS[player.weapon].name)
    if (weapon.current) weapon.current.dataset.weapon = player.weapon
    write(uses.current, player.uses === Infinity ? '' : '/'.repeat(player.uses))
  })
  useRaceEvent(game, (event) => {
    if (event.type === 'hit' && event.victim === PLAYER_ID) {
      root.current?.animate([{ transform: 'translateX(-9px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }], { duration: 240 })
    }
    const swapped = event.type === 'weaponBroke' || (event.type === 'pickup' && (event.kind === 'hammer' || event.kind === 'chain'))
    if (swapped) weapon.current?.animate(POP, { duration: 380, easing: 'ease-out' })
  })
  return (
    <div className="armour" ref={root}>
      <div className="bar" ref={bar}><i /><b /></div>
      <div className="weapon" ref={weapon} data-weapon="pipe">
        <Icon name="pipe" /><Icon name="hammer" /><Icon name="chain" />
        <span ref={name} />
        <span className="uses" ref={uses} />
        <span className="powers">{powers.map((id) => <PowerIcon key={id} id={id} />)}</span>
      </div>
    </div>
  )
}
