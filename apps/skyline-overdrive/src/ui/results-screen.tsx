import { useState } from 'react'
import type { Game } from '../play/game'
import { loadScores } from '../play/scores'
import type { RaceStats } from '../sim/quick-race'
import { ROSTER } from '../sim/roster'
import { clock, ordinal, verdict } from './format'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import type { Run } from './poster'
import { PosterCard } from './poster-card'
import { Facts, FinalScore, Stamp } from './result-parts'
import { ScoreTable } from './score-table'
import { TagEntry } from './tag-entry'
import { usePoster } from './use-poster'
import { useStamp } from './use-stamp'

export function ResultsScreen({ game }: { game: Game }) {
  const { stats } = useGameState(game)
  return stats && <Results game={game} stats={stats} />
}

function Results({ game, stats }: { game: Game; stats: RaceStats }) {
  const [signed, setSigned] = useState<{ run: Run; position: number } | null>(null)
  const stamped = useStamp(game)
  const poster = usePoster(game, signed && signed.run)
  const home = () => void game.toTitle()
  const sign = (tag: string) => setSigned({ run: { tag, stats, day: new Date() }, position: game.save(tag) })
  return (
    <main className={poster ? 'screen results with-poster' : 'screen results'}>
      <section className="result-card">
        <header>
          <p className="finish-place"><strong>{stats.place}</strong><em>{ordinal(stats.place)}</em></p>
          <Stamp rank={stats.rank} />
        </header>
        <p className="verdict">{verdict(stats)}</p>
        <FinalScore game={game} score={stats.score} />
        <div className="result-more">
          {signed ? (
            <>
              <Standing position={signed.position} />
              <ScoreTable entries={loadScores().slice(0, 5)} highlight={signed.position - 1} />
              <MenuList
                game={game} onBack={home}
                choices={[{ label: 'Ride again', act: () => void game.quickRace() }, ...(poster ? [poster.choice] : []), { label: 'Done', act: home }]}
              />
            </>
          ) : (
            <>
              <Facts
                facts={[
                  ['Knockouts', `${stats.knockouts} of ${ROSTER.length}`],
                  ['Near misses', String(stats.nearMisses)],
                  ['Best chain', String(stats.bestChain)],
                  ['Top speed', `${stats.topSpeedMph} mph`],
                  ['Time', clock(stats.seconds)],
                ]}
              />
              <TagEntry game={game} awake={stamped} onDone={sign} onSkip={home} />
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
