import { useRef } from 'react'
import type { Game } from '../../play/game'
import { clamp01 } from '../../sim/math'
import type { Rival } from '../../sim/rival'
import { isBoss } from '../../sim/roster'
import { fill, useFrame, write } from '../hooks'

const TANKS = 4

/** Shares of health left, one for every bar: a rig has one for each tank, and everyone else has just one. */
const partsOf = ({ tanks, health, maxHealth }: Rival): number[] =>
  tanks.length > 0 ? tanks.map((tank) => clamp01(tank.health / (maxHealth / tanks.length))) : [clamp01(health / maxHealth)]

/** A bar across the top for the one the whole area leads up to. */
export function BossBar({ game }: { game: Game }) {
  const root = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLElement>(null)
  const bars = useRef<Array<HTMLElement | null>>([])
  useFrame(game, () => {
    const boss = game.race.rivals.find(({ profile, state }) => isBoss(profile) && state !== 'down')
    root.current?.classList.toggle('on', boss !== undefined && game.race.phase === 'racing')
    if (!boss) return
    write(name.current, boss.profile.name)
    const parts = partsOf(boss)
    bars.current.forEach((bar, i) => {
      if (!bar) return
      bar.hidden = i >= parts.length
      fill(bar, parts[i] ?? 0)
    })
  })
  return (
    <div className="boss-bar" ref={root}>
      <strong ref={name} />
      <div>
        {Array.from({ length: TANKS }, (_, i) => (
          <div key={i} className="bar" ref={(element) => { bars.current[i] = element }}><i /><b /></div>
        ))}
      </div>
    </div>
  )
}
