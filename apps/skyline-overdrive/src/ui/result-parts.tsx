import { useEffect, useState } from 'react'
import type { Game } from '../play/game'
import { clamp } from '../sim/math'
import type { Rank } from '../sim/score'
import { points } from './format'

const COUNT_FOR = 1100

/** Counts up to the score, ticking as it goes. */
export function FinalScore({ game, score }: { game: Game; score: number }) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    const from = performance.now()
    let request = 0
    let lastTick = 0
    const step = (now: number) => {
      // The first frame can be older than the moment the counting began.
      const t = clamp((now - from) / COUNT_FOR, 0, 1)
      setValue(score * (1 - (1 - t) ** 3))
      if (now - lastTick > 55 && t < 0.96) {
        lastTick = now
        game.sound.play('uiTick')
      }
      if (t < 1) request = requestAnimationFrame(step)
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [game, score])
  return <p className="final-score">{points(value)}</p>
}

export function Stamp({ rank }: { rank: Rank }) {
  return <b className="rank worn" role="img" aria-label={`Rank ${rank}`}>{rank}</b>
}

export function Facts({ facts }: { facts: ReadonlyArray<readonly [label: string, value: string]> }) {
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  )
}
