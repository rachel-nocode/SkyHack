import { useEffect, useMemo, useState } from 'react'
import { idleLiveState, readLiveFallback, subscribeBooth } from '../game/broadcast'
import { formatMph, formatScore, todayKey } from '../game/ranks'
import {
  downloadCsv,
  exportScoresCsv,
  loadDailyScores,
  resetDailyScores,
} from '../game/storage'
import type { LiveState, ScoreEntry } from '../game/types'

export function LeaderboardView() {
  const [scores, setScores] = useState<ScoreEntry[]>(() => loadDailyScores())
  const [live, setLive] = useState<LiveState>(() => {
    const fallback = readLiveFallback()
    if (fallback?.type === 'live' || fallback?.type === 'idle') return fallback.payload
    return idleLiveState()
  })
  const [now, setNow] = useState(() => Date.now())
  const [opsOpen, setOpsOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    const refresh = () => setScores(loadDailyScores())
    const unsub = subscribeBooth((message) => {
      if (message.type === 'scores') setScores(message.payload)
      if (message.type === 'live' || message.type === 'idle') setLive(message.payload)
      if (message.type === 'scores') refresh()
    })
    const poll = window.setInterval(() => {
      refresh()
      setNow(Date.now())
      const latest = readLiveFallback()
      if (latest?.type === 'live' || latest?.type === 'idle') setLive(latest.payload)
    }, 400)
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith('skyline-overdrive-')) refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      unsub()
      window.clearInterval(poll)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.shiftKey && event.code === 'KeyO') {
        event.preventDefault()
        setOpsOpen((value) => !value)
        setConfirmReset(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const topTen = useMemo(() => scores.slice(0, 10), [scores])
  const liveFresh = now - live.updatedAt < 2500
  const nowPlaying = live.playing && liveFresh

  return (
    <div className="shell leaderboard-shell">
      <div className="dusk-bg" />
      <div className="board">
        <header className="board-head">
          <div>
            <p className="eyebrow">BOOTH DISPLAY · OFFLINE LIVE</p>
            <h1>SKYLINE OVERDRIVE</h1>
          </div>
          <div className="board-meta">
            <span>DAILY BOARD</span>
            <strong>{todayKey()}</strong>
          </div>
        </header>

        <div className={`ticker ${nowPlaying ? 'hot' : ''}`}>
          <span className="ticker-label">{nowPlaying ? 'NOW PLAYING' : 'STANDBY'}</span>
          {nowPlaying ? (
            <div className="ticker-stats">
              <strong>{formatScore(live.score)}</strong>
              <span>P{live.position}</span>
              <span>{formatMph(live.speedMph)} mph</span>
              <span>KO {live.kos}</span>
              <span>{live.timeLeft.toFixed(1)}s</span>
            </div>
          ) : (
            <div className="ticker-stats">
              <span>Waiting for the next challenger</span>
            </div>
          )}
        </div>

        <ol className="score-table">
          <li className="score-row head">
            <span>#</span>
            <span>TAG</span>
            <span>SCORE</span>
            <span>POS</span>
            <span>KO</span>
          </li>
          {topTen.map((entry, index) => (
            <li key={entry.id} className={`score-row ${index < 3 ? 'podium' : ''}`}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <span>
                {entry.tag}
                {entry.sample ? <em>SAMPLE</em> : null}
              </span>
              <span>{formatScore(entry.score)}</span>
              <span>P{entry.position}</span>
              <span>{entry.kos}</span>
            </li>
          ))}
        </ol>
      </div>

      <button
        type="button"
        className="ops-toggle"
        onClick={() => {
          setOpsOpen((value) => !value)
          setConfirmReset(false)
        }}
      >
        OPS
      </button>

      {opsOpen && (
        <aside className="ops-panel">
          <h2>Booth Operator</h2>
          <p>Shift+O toggles this panel. Daily scores stay on this machine.</p>
          {!confirmReset ? (
            <button type="button" className="btn ghost" onClick={() => setConfirmReset(true)}>
              Reset Daily Board
            </button>
          ) : (
            <div className="ops-confirm">
              <p>Reset today’s board and restore sample scores?</p>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setScores(resetDailyScores())
                  setConfirmReset(false)
                }}
              >
                Confirm Reset
              </button>
              <button type="button" className="btn ghost" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            className="btn ghost"
            onClick={() => downloadCsv(`skyline-overdrive-${todayKey()}.csv`, exportScoresCsv(scores))}
          >
            Export Scores CSV
          </button>
        </aside>
      )}
    </div>
  )
}
