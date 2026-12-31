import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { BoothLink, type LiveRide } from '../play/booth'
import { linkTo } from '../play/ghost-link'
import { loadScores, resetScores, scoresAsCsv, today, type ScoreEntry } from '../play/scores'
import type { OverdriveState } from '../sim/overdrive'
import type { StretchId } from '../sim/track'
import { BACKDROPS } from './backdrops'
import { gap, ordinal, points } from './format'
import { RideCode } from './ride-code'
import { ScoreTable } from './score-table'
import { useCrowd, type Ear } from './use-crowd'
import { Wordmark } from './wordmark'

/** With no news for this long, nobody is riding. */
const STALE = 2500
/** How many of the day's best are up. */
const BEST = 5

/** The second screen at a booth: who is riding now, and today's best. Works with no internet. */
export function Board() {
  const [entries, setEntries] = useState<ScoreEntry[]>(loadScores)
  const [newest, setNewest] = useState<string>()
  const [ride, setRide] = useState<LiveRide | null>(null)
  const heardAt = useRef(0)
  const { ear, toggle, jumper } = useCrowd()
  useEffect(() => {
    const link = new BoothLink()
    const stop = link.listen((message) => {
      if (message.type === 'ride') {
        heardAt.current = Date.now()
        setRide(message.ride.riding ? message.ride : null)
      } else if (message.type === 'scores') {
        setEntries(message.entries)
        setNewest(message.newest)
      }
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
  const [champion] = entries
  return (
    <main className="board">
      <Backdrop stretch={ride?.stretch} />
      <section className="board-now">
        <Wordmark />
        {ride && ear === 'on' && <Noise overdrive={ride.overdrive} ref={jumper} />}
        {ride ? <Riding ride={ride} /> : <p className="invite">Next rider, step up.</p>}
      </section>
      <section className="board-best">
        <h2>Today’s best</h2>
        <ScoreTable entries={entries} best={BEST} newest={newest} />
        {champion?.ride && <RideCode link={linkTo(champion.ride)}>Scan to race <strong>{champion.tag}</strong> on your phone</RideCode>}
      </section>
      <Operator entries={entries} onReset={setEntries} ear={ear} onEar={toggle} />
    </main>
  )
}

/** The view behind the board follows the ride. Each stretch fades in on top of the one before it. */
function Backdrop({ stretch = 'golden' }: { stretch?: StretchId }) {
  const [views, setViews] = useState<readonly StretchId[]>([stretch])
  if (views[views.length - 1] !== stretch) setViews([views[views.length - 1], stretch])
  return <div className="backdrop">{views.map((view) => <img key={view} src={BACKDROPS[view]} alt="" />)}</div>
}

const CHANT: Record<OverdriveState, string> = { filling: 'Make some noise!', saved: 'Make some noise!', ready: 'You filled it!', on: 'Overdrive!', ending: 'Overdrive!' }

/** The crowd's share in the ride. The words jump with the noise, and the noise fills the bar. */
function Noise({ overdrive: { meter, state }, ref }: { overdrive: LiveRide['overdrive']; ref: RefObject<HTMLElement | null> }) {
  return (
    <section className="noise" data-state={state} ref={ref}>
      <strong>{CHANT[state]}</strong>
      <div className="bar" style={{ '--level': meter } as CSSProperties}><b /></div>
    </section>
  )
}

function Riding({ ride }: { ride: LiveRide }) {
  const { score, place, ghost, charge = 0, mph, knockouts, progress, road, marks } = ride
  return (
    <div className="riding">
      <p className={ghost && ghost.lead > 0 ? 'riding-label ahead' : 'riding-label'}>{ghost ? gap(ghost.lead, ghost.tag) : 'Riding now'}</p>
      {place
        ? <p className="riding-place"><strong>{place}</strong><em>{ordinal(place)}</em></p>
        : <p className="riding-place"><strong>{Math.ceil(charge * 100)}</strong><em>% battery</em></p>}
      <p className="riding-score">{points(score)}</p>
      <dl>
        <div><dt>Knockouts</dt><dd>{knockouts}</dd></div>
        <div><dt>Speed</dt><dd>{mph} mph</dd></div>
        <div><dt>Road</dt><dd>{road}</dd></div>
      </dl>
      <div className="track">
        {marks.map((mark) => <b key={mark} style={{ left: `${mark * 100}%` }} />)}
        {ghost && <em className="ghost" style={{ left: `${ghost.progress * 100}%` }} />}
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

const EAR: Record<Ear, string> = { off: 'Listen to the crowd', asking: 'Asking for the microphone', on: 'Stop listening', refused: 'No microphone. Try again' }

interface OperatorProps {
  entries: readonly ScoreEntry[]
  onReset: (entries: ScoreEntry[]) => void
  ear: Ear
  onEar: () => void
}

/** Tools for whoever runs the booth. Tucked away, because the crowd is watching. */
function Operator({ entries, onReset, ear, onEar }: OperatorProps) {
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
          <p>Cheering fills the rider’s overdrive. Only how loud it is gets used. No sound is kept or sent.</p>
          <button type="button" className="button plain" onClick={onEar}>{EAR[ear]}</button>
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
