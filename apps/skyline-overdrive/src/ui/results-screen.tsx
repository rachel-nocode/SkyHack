import { useEffect, useRef, useState } from 'react'
import type { RaceStats } from '../sim/race'
import { ROSTER } from '../sim/roster'
import type { Game } from '../play/game'
import { loadScores } from '../play/scores'
import { clock, ordinal, points, verdict } from './format'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import type { Run } from './poster'
import { PosterCard } from './poster-card'
import { ScoreTable } from './score-table'
import { TagEntry } from './tag-entry'
import { usePoster } from './use-poster'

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
  const [signed, setSigned] = useState<{ run: Run; position: number } | null>(null)
  const [stamped, setStamped] = useState(false)
  const poster = usePoster(game, signed && signed.run)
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
  const sign = (tag: string) => setSigned({ run: { tag, stats, day: new Date() }, position: game.save(tag) })
  return (
    <main className={poster ? 'screen results with-poster' : 'screen results'}>
      <section className="result-card">
        <header>
          <p className="finish-place"><strong>{stats.place}</strong><em>{ordinal(stats.place)}</em></p>
          <p className="stamp" aria-label={`Rank ${stats.rank}`}>{stats.rank}</p>
        </header>
        <p className="verdict">{verdict(stats)}</p>
        <p className="final-score">{points(score)}</p>
        <div className="result-more">
          {signed ? (
            <>
              <Standing position={signed.position} />
              <ScoreTable entries={loadScores().slice(0, 5)} highlight={signed.position - 1} />
              <MenuList
                game={game} onBack={() => game.toTitle()}
                choices={[{ label: 'Ride again', act: () => game.start() }, ...(poster ? [poster.choice] : []), { label: 'Done', act: () => game.toTitle() }]}
              />
            </>
          ) : (
            <>
              <dl>
                {facts.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <TagEntry game={game} awake={stamped} onDone={sign} onSkip={() => game.toTitle()} />
            </>
          )}
        </div>
      </section>
      {poster && signed && <PosterCard game={game} run={signed.run} url={poster.picture?.url} />}
    </main>
  )
}

function Standing({ position }: { position: number }) {
  return <p className="standing">You are <strong>{position}{ordinal(position)}</strong> on today’s board.</p>
}
