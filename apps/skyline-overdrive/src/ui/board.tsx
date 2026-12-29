import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { BoothLink, type LiveRide } from '../play/booth'
import { loadScores, resetScores, scoresAsCsv, today, type ScoreEntry } from '../play/scores'
import { STRETCHES, TRACK_LENGTH, type StretchId } from '../sim/track'
import afterdark from './backdrops/afterdark.webp'
import atrium from './backdrops/atrium.webp'
import golden from './backdrops/golden.webp'
import thunderhead from './backdrops/thunderhead.webp'
import { ordinal, points } from './format'
import { ScoreTable } from './score-table'
import { Wordmark } from './wordmark'

/** With no news for this long, nobody is riding. */
const STALE = 2500

/** Photos taken in the game. They cost nothing to show, so the race keeps the whole graphics card. */
const PHOTOS: Record<StretchId, string> = { golden, atrium, thunderhead, afterdark }

/** The second screen at a booth: who is riding now, and today's best. Works with no internet. */
export function Board() {
  const [entries, setEntries] = useState<ScoreEntry[]>(loadScores)
  const [newest, setNewest] = useState<string>()
  const [ride, setRide] = useState<LiveRide | null>(null)
  const heardAt = useRef(0)
  useEffect(() => {
    const link = new BoothLink()
    const stop = link.listen((message) => {
      if (message.type === 'ride') {
        heardAt.current = Date.now()
        setRide(message.ride.riding ? message.ride : null)
        return
      }
      setEntries(message.entries)
      setNewest(message.newest)
    })
    const check = window.setInterval(() => {
      if (Date.now() - heardAt.current > STALE) setRide(null)
    }, 1000)
    return () => {
      stop()
      link.close()
      window.clearInterval(check)
    }
  }, [])
  const top = entries.slice(0, 10)
  return (
    <main className="board">
      <Backdrop stretch={ride?.stretch} />
      <section className="board-now">
        <Wordmark />
        {ride ? <Riding ride={ride} /> : <p className="invite">Next rider, step up.</p>}
      </section>
      <section className="board-best">
        <h2>Today’s best</h2>
        <ScoreTable entries={top} highlight={top.findIndex((entry) => entry.id === newest)} />
      </section>
      <Operator entries={entries} onReset={setEntries} />
    </main>
  )
}

/** The view behind the board follows the ride. Each stretch fades in on top of the one before it. */
function Backdrop({ stretch }: { stretch?: string }) {
  const reached = Math.max(0, STRETCHES.findIndex(({ name }) => name === stretch))
  return (
    <div className="backdrop">
      {STRETCHES.map(({ id }, i) => <img key={id} src={PHOTOS[id]} alt="" className={i <= reached ? 'reached' : ''} />)}
    </div>
  )
}

function Riding({ ride }: { ride: LiveRide }) {
  const { score, place, mph, knockouts, progress, stretch } = ride
  return (
    <div className="riding">
      <p className="riding-label">Riding now</p>
      <p className="riding-place"><strong>{place}</strong><em>{ordinal(place)}</em></p>
      <p className="riding-score">{points(score)}</p>
      <dl>
        <div><dt>Knockouts</dt><dd>{knockouts}</dd></div>
        <div><dt>Speed</dt><dd>{mph} mph</dd></div>
        <div><dt>Road</dt><dd>{stretch}</dd></div>
      </dl>
      <div className="track">
        {STRETCHES.slice(1).map(({ id, from }) => <b key={id} style={{ left: `${(from / TRACK_LENGTH) * 100}%` }} />)}
        <em style={{ left: `${progress * 100}%` }} />
      </div>
    </div>
  )
}

function save(name: string, text: string): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

/** Tools for whoever runs the booth. Tucked away, because the crowd is watching. */
function Operator({ entries, onReset }: { entries: readonly ScoreEntry[]; onReset: (entries: ScoreEntry[]) => void }) {
  const [open, setOpen] = useState(false)
  const [sure, setSure] = useState(false)
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.shiftKey && event.code === 'KeyO') setOpen(!open)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  return (
    <aside className={open ? 'operator open' : 'operator'}>
      <button type="button" className="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Staff</button>
      {open && (
        <div>
          <p>Scores stay on this computer. Shift+O opens this panel.</p>
          <button type="button" className="button plain" onClick={() => save(`skyline-overdrive-${today()}.csv`, scoresAsCsv(entries))}>Download scores</button>
          <button
            type="button"
            className="button plain"
            onBlur={() => setSure(false)}
            onClick={() => {
              if (sure) onReset(resetScores())
              setSure(!sure)
            }}
          >
            {sure ? 'Really clear today?' : 'Clear today'}
          </button>
        </div>
      )}
    </aside>
  )
}
