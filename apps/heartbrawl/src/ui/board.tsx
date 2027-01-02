import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { NAME } from '../name'
import { BoothLink, type LiveRide } from '../play/booth'
import { linkTo } from '../play/ghost-link'
import { loadScores, resetScores, scoresAsCsv, today, type ScoreEntry } from '../play/scores'
import type { OverdriveState } from '../sim/overdrive'
import type { StretchId } from '../sim/track'
import { BACKDROPS } from './backdrops'
import { gap, ordinal, points } from './format'
import { useScreenOn } from './hooks'
import { Slip } from './paper/slip'
import { RideCode } from './ride-code'
import { ScoreTable } from './score-table'
import { StillWorld } from './ticket/still-world'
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
  useScreenOn()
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
      link.send({ type: 'watching' })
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
    <main className={ride ? 'board' : 'board idle'}>
      <Backdrop stretch={ride?.stretch} />
      <Slip
        className="board-now"
        head={<><Wordmark />{ride ? <Riding ride={ride} /> : <p className="verdict">Next rider, step up.</p>}</>}
      >
        {ride && ear === 'on' && <Noise overdrive={ride.overdrive} ref={jumper} />}
      </Slip>
      <Slip
        className="board-best"
        head={<><h2 className="worn">Today’s best</h2><ScoreTable entries={entries} best={BEST} newest={newest} /></>}
      >
        {champion?.ride && <RideCode link={linkTo(champion.ride)}>Scan to race <strong>{champion.tag}</strong> on your phone</RideCode>}
      </Slip>
      <Operator entries={entries} onReset={setEntries} ear={ear} onEar={toggle} />
    </main>
  )
}

/** Nobody riding: the cold world of the start screen, with only the heart beating. Colours come with the first rider. */
const STILL = 'still'
type View = StretchId | typeof STILL

/** The view behind the board follows the ride. Each stretch fades in on top of the one before it. */
function Backdrop({ stretch = STILL }: { stretch?: View }) {
  const [views, setViews] = useState<readonly View[]>([stretch])
  if (views[views.length - 1] !== stretch) setViews([views[views.length - 1], stretch])
  return (
    <div className="backdrop">
      {views.map((view) => <div key={view}>{view === STILL ? <StillWorld /> : <img className="road-photo" src={BACKDROPS[view]} alt="" />}</div>)}
    </div>
  )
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
      <p className={ghost ? 'duel' : 'verdict'}>{ghost ? gap(ghost.lead, ghost.tag) : 'Riding now'}</p>
      {place
        ? <p className="finish-place"><strong>{place}</strong><em>{ordinal(place)}</em></p>
        : <p className="finish-place"><strong>{Math.ceil(charge * 100)}</strong><em>%</em></p>}
      <p className="final-score">{points(score)}</p>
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
        <div className="paper">
          <p>Cheering fills the rider’s overdrive. Only how loud it is gets used. No sound is kept or sent.</p>
          <button type="button" className="button" onClick={onEar}>{EAR[ear]}</button>
          <p>Scores stay on this computer. Shift+O opens this panel.</p>
          <button type="button" className="button" onClick={() => save(`${NAME.toLowerCase()}-${today()}.csv`, scoresAsCsv(entries))}>Download scores</button>
          <button
            type="button"
            className="button"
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
