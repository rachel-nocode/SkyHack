import { useRef, type RefObject } from 'react'
import type { Game } from '../../play/game'
import type { RoadSpot } from '../../render/ribbon'
import { isHeavy } from '../../sim/bodies'
import { clamp, clamp01 } from '../../sim/math'
import { isWindingUp } from '../../sim/rider'
import type { Rival } from '../../sim/rival'
import { fill, useFrame, write } from '../hooks'
import { GhostTag } from './ghost-tag'
import { isFree, patchesOf } from './patch'

/** How many names can be up at once. */
const SLOTS = 7
const AHEAD = 78
const BEHIND = 9
/** Room a name takes up on screen, in pixels at full size: half its width, and its height. */
const ROOM = { half: 44, tall: 34 }
const LEADER_ROOM = { half: 88, tall: 44 }
/** Metres of advantage for a name that is already showing, so two rivals side by side don't flicker. */
const STAYS = 5

interface Slot {
  /** Whose name it is, by rider id. */
  owner: number
  plate: HTMLDivElement | null
  name: HTMLElement | null
  ring: HTMLElement | null
}

const newSlots = (): Slot[] => Array.from({ length: SLOTS }, () => ({ owner: 0, plate: null, name: null, ring: null }))
const NUMBERS = Array.from({ length: SLOTS }, (_, i) => i)

/** Names and health floating over rivals, and the ring that closes in when one is about to swing. They share the `display` with the headlines and the tips. */
export function Plates({ game, display }: { game: Game; display: RefObject<HTMLElement | null> }) {
  const slots = useRef(newSlots())
  const showing = useRef(new Set<number>())
  useFrame(game, () => {
    const { race, show } = game
    const { innerWidth: width, innerHeight: height } = window
    const taken = patchesOf(display.current)
    const turn = ({ id, s }: Rival) => Math.abs(s - race.player.s) - (showing.current.has(id) ? STAYS : 0)
    // A rig has a bar of its own at the top of the screen.
    const near = race.rivals
      .filter(({ state, s, tanks }) => state !== 'down' && tanks.length === 0 && s - race.player.s < AHEAD && race.player.s - s < BEHIND)
      .sort((a, b) => turn(a) - turn(b))
      .slice(0, SLOTS)
    hand(slots.current, near)
    const seen = (spot: RoadSpot, lift: number) => show.locate({ ...spot, h: spot.h + lift })
    // A headline or a tip goes first, then the closest rival. Anyone whose name would land on top of those waits for a gap.
    for (const rival of near) {
      const slot = slots.current.find(({ owner }) => owner === rival.id)
      const spot = show.actor(rival.id)?.spot
      if (!slot?.plate || !slot.ring) continue
      const { plate, ring } = slot
      const { profile, body, attack } = rival
      const away = Math.max(0, rival.s - race.player.s)
      const at = race.phase === 'racing' && spot ? seen(spot, isHeavy(body) ? body.height + 0.5 : 2.05) : null
      showing.current.delete(rival.id)
      if (at && at.x > 0.02 && at.x < 0.98 && at.y > 0.03 && at.y < 0.9) {
        const [x, y] = [at.x * width, at.y * height]
        const size = clamp(1.06 - away / 130, 0.55, 1)
        const room = profile.style === 'leader' ? LEADER_ROOM : ROOM
        const patch = { x, y, half: room.half * size, tall: room.tall * size }
        if (isFree(patch, taken)) {
          showing.current.add(rival.id)
          taken.push(patch)
        }
        plate.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(3)})`
        plate.style.setProperty('--tone', profile.colors[1])
        plate.classList.toggle('leader', profile.style === 'leader')
        write(slot.name, profile.name)
        fill(plate, clamp01(rival.health / rival.maxHealth))
      }
      plate.style.opacity = showing.current.has(rival.id) ? clamp(1.35 - away / 62, 0.25, 1).toFixed(2) : '0'
      const chest = at && spot && attack && isWindingUp(rival) && !isHeavy(body) ? seen(spot, 1.05) : null
      ring.style.opacity = chest ? '1' : '0'
      if (!chest || !attack) continue
      const left = 1 - attack.time / attack.move.windup
      ring.style.transform = `translate(${(chest.x * width).toFixed(1)}px, ${(chest.y * height).toFixed(1)}px) translate(-50%, -50%) scale(${(0.62 + left * 1.25).toFixed(3)})`
    }
  })
  return (
    <div className="plates" aria-hidden="true">
      <GhostTag game={game} display={display} />
      {NUMBERS.map((i) => (
        <div key={i} className="plate" ref={(element) => { slots.current[i].plate = element }}>
          <span ref={(element) => { slots.current[i].name = element }} />
          <i />
        </div>
      ))}
      {NUMBERS.map((i) => <b key={i} ref={(element) => { slots.current[i].ring = element }} />)}
    </div>
  )
}

/** Gives everyone nearby a slot. Whoever has one keeps it, so names never jump from one plate to another. */
function hand(slots: readonly Slot[], near: readonly Rival[]): void {
  for (const slot of slots) {
    if (slot.owner === 0 || near.some(({ id }) => id === slot.owner)) continue
    slot.owner = 0
    if (slot.plate) slot.plate.style.opacity = '0'
    if (slot.ring) slot.ring.style.opacity = '0'
  }
  for (const { id } of near) {
    if (slots.some(({ owner }) => owner === id)) continue
    const free = slots.find(({ owner }) => owner === 0)
    if (free) free.owner = id
  }
}
