import { useEffect, useRef, useState } from 'react'
import type { RaceStats } from '../sim/race'
import { ROSTER } from '../sim/roster'
import type { Game } from '../play/game'
import { loadScores } from '../play/scores'
import { clock, ordinal, points } from './format'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import { ScoreTable } from './score-table'
import { TagEntry } from './tag-entry'

/** What to say about each kind of finish. Kind, but honest. */
function verdict({ place, knockouts }: RaceStats): string {
  if (place === 1 && knockouts === ROSTER.length) return 'Nobody left standing.'
  if (place === 1) return 'You own the skyline.'
  if (knockouts >= 4) return 'They will remember you.'
  if (place <= 3) return 'So close to the front.'
  return 'The road is still there. Go again.'
}

/** The stamp lands just after the score stops counting. */
const COUNT_FOR = 1100
const STAMP_AT = 1150

function useCount(target: number, tick: () => void): number {
  const [value, setValue] = useState(0)
  const onTick = useRef(tick)
  useEffect(() => {
    const from = performance.now()
    let request = 0
    let lastTick = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - from) / COUNT_FOR)
      setValue(target * (1 - (1 - t) ** 3))
      if (now - lastTick > 55 && t < 0.96) {
        lastTick = now
        onTick.current()
      }
      if (t < 1) request = requestAnimationFrame(step)
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [target])
  return value
}

export function ResultsScreen({ game }: { game: Game }) {
  const { stats } = useGameState(game)
  return stats && <Results game={game} stats={stats} />
}

function Results({ game, stats }: { game: Game; stats: RaceStats }) {
  const [position, setPosition] = useState(0)
  const [stamped, setStamped] = useState(false)
  const score = useCount(stats.score, () => game.sound.play('uiTick'))
  useEffect(() => {
    const timer = window.setTimeout(() => {
      game.sound.play('uiStamp')
      setStamped(true)
    }, STAMP_AT)
    return () => window.clearTimeout(timer)
  }, [game])
  const facts: Array<[string, string]> = [
    ['Knockouts', `${stats.knockouts} of ${ROSTER.length}`],
    ['Near misses', String(stats.nearMisses)],
    ['Best chain', String(stats.bestChain)],
    ['Top speed', `${stats.topSpeedMph} mph`],
    ['Time', clock(stats.seconds)],
  ]
  return (
    <main className="screen results">
      <section className="result-card">
        <header>
          <p className="finish-place"><strong>{stats.place}</strong><em>{ordinal(stats.place)}</em></p>
          <p className="stamp" aria-label={`Rank ${stats.rank}`}>{stats.rank}</p>
        </header>
        <p className="verdict">{verdict(stats)}</p>
        <p className="final-score">{points(score)}</p>
        <div className="result-more">
          {position > 0 ? (
            <>
              <Standing position={position} />
              <ScoreTable entries={loadScores().slice(0, 5)} highlight={position - 1} />
              <MenuList game={game} onBack={() => game.toTitle()} choices={[{ label: 'Ride again', act: () => game.start() }, { label: 'Done', act: () => game.toTitle() }]} />
            </>
          ) : (
            <>
              <dl>
                {facts.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <TagEntry game={game} awake={stamped} onDone={(tag) => setPosition(game.save(tag))} onSkip={() => game.toTitle()} />
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function Standing({ position }: { position: number }) {
  return <p className="standing">You are <strong>{position}{ordinal(position)}</strong> on today’s board.</p>
}
