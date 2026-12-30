import { useState } from 'react'
import type { Game } from '../play/game'
import { loadScores } from '../play/scores'
import type { RaceStats } from '../sim/quick-race'
import { ROSTER } from '../sim/roster'
import { clock, duel, ordinal, verdict } from './format'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import type { Run } from './poster'
import { PosterCard } from './poster-card'
import { Facts, FinalScore, Stamp } from './result-parts'
import { RideCode } from './ride-code'
import { ScoreTable } from './score-table'
import { TagEntry } from './tag-entry'
import { useDare } from './use-dare'
import { usePoster } from './use-poster'
import { useStamp } from './use-stamp'

export function ResultsScreen({ game }: { game: Game }) {
  const { stats } = useGameState(game)
  return stats && <Results game={game} stats={stats} />
}

/** How many of the day's best are on the page. */
const BEST = 5

function Results({ game, stats }: { game: Game; stats: RaceStats }) {
  const { device } = useGameState(game)
  const [signed, setSigned] = useState<{ run: Run; id: string; position: number } | null>(null)
  const stamped = useStamp(game)
  const poster = usePoster(game, signed && signed.run)
  const dare = useDare(game, signed && signed.run)
  const home = () => void game.toTitle()
  const sign = (tag: string) => setSigned({ run: { tag, stats, day: new Date() }, ...game.save(tag, stats) })
  return (
    <main className={poster ? 'screen results with-poster' : 'screen results'}>
      <section className="result-card">
        <header>
          <p className="finish-place"><strong>{stats.place}</strong><em>{ordinal(stats.place)}</em></p>
          <Stamp rank={stats.rank} />
        </header>
        <p className="verdict">{verdict(stats)}</p>
        {stats.ghost && <p className="duel">{duel(stats.seconds, stats.ghost)}</p>}
        <FinalScore game={game} score={stats.score} />
        <div className="result-more">
          {signed ? (
            <>
              <Standing position={signed.position} />
              <ScoreTable entries={loadScores()} best={BEST} newest={signed.id} />
              <MenuList
                game={game} onBack={home}
                choices={[
                  { label: 'Ride again', act: () => void game.again() },
                  ...(dare ? [dare.choice] : []), ...(poster ? [poster.choice] : []),
                  { label: 'Done', act: home },
                ]}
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
      {poster && dare && signed && (
        <div className="take-home">
          <PosterCard game={game} run={signed.run} url={poster.picture?.url} />
          {/* Nobody can scan the phone they are holding. */}
          {device !== 'touch' && <RideCode link={dare.link}>Scan to race <strong>{signed.run.tag}</strong> on your phone</RideCode>}
        </div>
      )}
    </main>
  )
}

function Standing({ position }: { position: number }) {
  return <p className="standing">You are <strong>{position}{ordinal(position)}</strong> on today’s board.</p>
}
