import { useState, type CSSProperties } from 'react'
import type { Game } from '../../play/game'
import { toneOf } from '../../power-icons'
import { POWERS, wayAt, type PowerId } from '../../sim/powers'
import { useFrame } from '../hooks'
import { PowerIcon } from '../icons'

/** This close to the gate, in metres, the real signs are big enough. The tags get out of their way. */
const SIGNS_IN_SIGHT = 120

interface Seen {
  /** The powers to show, from left to right like the ways through the gate. */
  tags: readonly PowerId[]
  /** The one that the rider is heading for, or has just picked. */
  mine: PowerId | null
  picked: boolean
}

const NOTHING: Seen = { tags: [], mine: null, picked: false }

function look({ race: { goal, player, track } }: Game): Seen {
  if (goal.kind !== 'delivery' || !goal.offering) return NOTHING
  const { offer, picked } = goal
  if (picked) return { tags: [picked], mine: picked, picked: true }
  return track.course.length - player.s < SIGNS_IN_SIGHT ? NOTHING : { tags: offer, mine: offer[wayAt(player.x)], picked: false }
}

/** What waits in the next gate, on tags that hang from the road on the map, and then the one that was picked. */
export function Offer({ game }: { game: Game }) {
  const [seen, setSeen] = useState(NOTHING)
  useFrame(game, () => {
    const now = look(game)
    if (now.mine !== seen.mine || now.picked !== seen.picked) setSeen(now)
  })
  const { tags, mine, picked } = seen
  return (
    <div className={picked ? 'offer picked' : 'offer'} role="status">
      {mine && (
        <>
          <ul key={String(picked)}>
            {tags.map((id) => (
              <li key={id} className={id === mine ? 'power-tag mine' : 'power-tag'} style={{ '--tone': toneOf(id) } as CSSProperties}>
                <div className="paper">
                  <PowerIcon id={id} />
                  <strong>{POWERS[id].name}</strong>
                  {picked && <small>{POWERS[id].note}</small>}
                </div>
                {picked && <b className="rubber">Yours</b>}
              </li>
            ))}
          </ul>
          {!picked && <p key={mine} className="paper strip">{POWERS[mine].note}</p>}
        </>
      )}
    </div>
  )
}
