import { useRef, type CSSProperties } from 'react'
import { clamp, clamp01 } from '../sim/math'
import { WEAPONS } from '../sim/moves'
import { MPH } from '../sim/race'
import { isWindingUp } from '../sim/rider'
import { FIELD_SIZE, ROSTER } from '../sim/roster'
import { GAP, STRETCHES, TRACK_LENGTH } from '../sim/track'
import type { Game } from '../play/game'
import { Callouts, Countdown, Feed } from './callouts'
import { Coach } from './coach'
import { clock, ordinal, points } from './format'
import { fill, useFrame, useGameState, useRaceEvent, write } from './hooks'
import { Icon } from './icons'
import { TouchControls } from './touch-controls'

interface Part {
  game: Game
}

const POP: Keyframe[] = [{ transform: 'scale(1.28)' }, { transform: 'scale(0.96)', offset: 0.6 }, { transform: 'scale(1)' }]

/** Everything on screen during a race. */
export function Hud({ game }: Part) {
  const { device, paused } = useGameState(game)
  const root = useRef<HTMLDivElement>(null)
  // Written to attributes, so React's own class names stay out of the way.
  useFrame(game, () => {
    root.current?.toggleAttribute('data-watching', game.race.takedown !== null)
    root.current?.toggleAttribute('data-over', game.race.phase === 'finished')
  })
  return (
    <div className={`hud hud-${device}${paused ? ' away' : ''}`} ref={root}>
      <Plates game={game} />
      <EdgeWarning game={game} />
      <div className="hud-left">
        <Place game={game} />
        <Knockouts game={game} />
        <Armour game={game} />
      </div>
      <Route game={game} />
      <div className="hud-right">
        <Score game={game} />
        <Feed game={game} />
        <Speed game={game} />
      </div>
      <Callouts game={game} />
      <Countdown game={game} />
      <Coach game={game} />
      {device === 'touch' && <TouchControls game={game} />}
    </div>
  )
}

function Place({ game }: Part) {
  const root = useRef<HTMLDivElement>(null)
  const number = useRef<HTMLElement>(null)
  const suffix = useRef<HTMLElement>(null)
  useFrame(game, () => {
    const { place } = game.race
    write(number.current, String(place))
    write(suffix.current, ordinal(place))
  })
  useRaceEvent(game, (event) => {
    if (event.type === 'place' && event.gained) root.current?.animate(POP, { duration: 380, easing: 'ease-out' })
  })
  return (
    <div className="place" ref={root}>
      <strong ref={number}>{FIELD_SIZE}</strong>
      <span>
        <em ref={suffix}>th</em>
        <small>of {FIELD_SIZE}</small>
      </span>
    </div>
  )
}

/** A helmet in each rival's colour. They get crossed out as riders go down. */
function Knockouts({ game }: Part) {
  const root = useRef<HTMLDivElement>(null)
  useFrame(game, () => {
    const marks = root.current?.children
    if (!marks) return
    game.race.rivals.forEach((rival, i) => marks[i].classList.toggle('out', rival.state === 'down'))
  })
  return (
    <div className="knockouts" ref={root} role="img" aria-label="Rivals still riding">
      {ROSTER.map(({ name, colors }) => (
        <svg key={name} viewBox="0 0 24 22" style={{ '--tone': colors[1] } as CSSProperties}>
          <path d="M2.900 13.500C2.500 7 7.100 2.500 13 2.500c5 0 8.300 3.100 8.800 6.700l-9.600 1.200c-1.200.2-1.600 1.200-1.300 2.200l.7 2.200c.3.8 1 1.200 1.800 1.200h7.900l-.6 2.400c-.2.8-.8 1.200-1.600 1.200H8.500c-3.300 0-5.400-2.600-5.600-6.100z" />
          <path d="m4 3 16 16M20 3 4 19" />
        </svg>
      ))}
    </div>
  )
}

function Armour({ game }: Part) {
  const root = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const weapon = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLSpanElement>(null)
  const uses = useRef<HTMLSpanElement>(null)
  useFrame(game, () => {
    const { player } = game.race
    const level = clamp01(player.health / player.maxHealth)
    fill(bar.current, level)
    root.current?.classList.toggle('low', level < 0.3)
    write(name.current, WEAPONS[player.weapon].name)
    if (weapon.current) weapon.current.dataset.weapon = player.weapon
    write(uses.current, player.uses === Infinity ? '' : '/'.repeat(player.uses))
  })
  useRaceEvent(game, (event) => {
    if (event.type === 'hit' && event.victim === 0) {
      root.current?.animate([{ transform: 'translateX(-9px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }], { duration: 240 })
    }
    const swapped = event.type === 'weaponBroke' || (event.type === 'pickup' && (event.kind === 'hammer' || event.kind === 'chain'))
    if (swapped) weapon.current?.animate(POP, { duration: 380, easing: 'ease-out' })
  })
  return (
    <div className="armour" ref={root}>
      <div className="bar" ref={bar}><i /><b /></div>
      <div className="weapon" ref={weapon} data-weapon="pipe">
        <Icon name="pipe" /><Icon name="hammer" /><Icon name="chain" />
        <span ref={name} />
        <span className="uses" ref={uses} />
      </div>
    </div>
  )
}

function Speed({ game }: Part) {
  const speed = useRef<HTMLElement>(null)
  const nitro = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  useFrame(game, () => {
    const { race } = game
    write(speed.current, String(Math.round(race.player.v * MPH)))
    fill(nitro.current, race.nitro)
    root.current?.classList.toggle('burning', race.boosting)
  })
  useRaceEvent(game, (event) => {
    if (event.type === 'empty') nitro.current?.animate([{ opacity: 0.2 }, { opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], { duration: 320 })
  })
  return (
    <div className="speed" ref={root}>
      <p><strong ref={speed}>0</strong><small>mph</small></p>
      <div className="bar nitro" ref={nitro}><i /><b /></div>
    </div>
  )
}

function Score({ game }: Part) {
  const total = useRef<HTMLElement>(null)
  const chain = useRef<HTMLDivElement>(null)
  const times = useRef<HTMLElement>(null)
  const shown = useRef(0)
  useFrame(game, (dt) => {
    const { score } = game.race
    // Counts up quickly instead of jumping, so points feel earned.
    shown.current = score.total < shown.current ? score.total : Math.min(score.total, shown.current + Math.max(60, (score.total - shown.current) * 9) * dt)
    write(total.current, points(shown.current))
    write(times.current, `×${score.multiplier}`)
    fill(chain.current, score.heat)
    chain.current?.classList.toggle('on', score.multiplier > 1)
  })
  return (
    <div className="score">
      <strong ref={total}>0</strong>
      <div className="chain" ref={chain}><em ref={times}>×1</em><i /></div>
    </div>
  )
}

const along = (s: number) => `${(clamp01(s / TRACK_LENGTH) * 100).toFixed(2)}%`

function Route({ game }: Part) {
  const time = useRef<HTMLSpanElement>(null)
  const you = useRef<HTMLElement>(null)
  const others = useRef<Array<HTMLElement | null>>([])
  useFrame(game, () => {
    const { race } = game
    write(time.current, clock(race.time))
    if (you.current) you.current.style.left = along(race.player.s)
    race.rivals.forEach((rival, i) => {
      const mark = others.current[i]
      if (!mark) return
      mark.style.left = along(rival.s)
      mark.classList.toggle('out', rival.state === 'down')
    })
  })
  return (
    <div className="route">
      <div className="track">
        {STRETCHES.slice(1).map(({ id, from }) => <b key={id} style={{ left: along(from) }} />)}
        <u style={{ left: along(GAP.from), width: '1.6%' }} />
        {ROSTER.map(({ name, colors }, i) => (
          <i key={name} ref={(element) => { others.current[i] = element }} style={{ background: colors[1] }} />
        ))}
        <em ref={you} />
      </div>
      <span ref={time}>0:00.0</span>
    </div>
  )
}

const PLATE_AHEAD = 78
const PLATE_BEHIND = 9
/** Room a name takes up on screen, in pixels at full size: half its width, and its height. */
const PLATE_ROOM = { half: 44, tall: 34 }
const LEADER_ROOM = { half: 74, tall: 44 }
/** Metres of advantage for a name that is already showing, so two rivals side by side don't flicker. */
const PLATE_STAYS = 5

/** Names and health floating over rivals, and the ring that closes in when one is about to swing. */
function Plates({ game }: Part) {
  const plates = useRef<Array<HTMLDivElement | null>>([])
  const rings = useRef<Array<HTMLElement | null>>([])
  const showing = useRef(ROSTER.map(() => false))
  useFrame(game, () => {
    const { race, show } = game
    const { innerWidth: width, innerHeight: height } = window
    const taken: Array<{ x: number; y: number; half: number; tall: number }> = []
    const turn = (i: number) => Math.abs(race.rivals[i].s - race.player.s) - (showing.current[i] ? PLATE_STAYS : 0)
    // The closest rival goes first. Anyone whose name would land on top of a closer one waits for a gap.
    for (const i of ROSTER.map((_, i) => i).sort((a, b) => turn(a) - turn(b))) {
      const rival = race.rivals[i]
      const plate = plates.current[i]
      const ring = rings.current[i]
      if (!plate || !ring) continue
      const away = rival.s - race.player.s
      const wanted = race.phase === 'racing' && rival.state !== 'down' && away < PLATE_AHEAD && away > -PLATE_BEHIND
      const { spot } = show.racer(rival.id)
      const at = wanted ? show.locate({ ...spot, h: spot.h + 2.05 }) : null
      const inside = at !== null && at.x > 0.02 && at.x < 0.98 && at.y > 0.03 && at.y < 0.9
      if (inside) {
        const [x, y] = [at.x * width, at.y * height]
        const size = clamp(1.06 - Math.max(0, away) / 130, 0.55, 1)
        const room = ROSTER[i].style === 'leader' ? LEADER_ROOM : PLATE_ROOM
        const [half, tall] = [room.half * size, room.tall * size]
        showing.current[i] = !taken.some((other) => Math.abs(other.x - x) < other.half + half && Math.abs(other.y - y) < Math.max(other.tall, tall))
        if (showing.current[i]) taken.push({ x, y, half, tall })
        plate.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(3)})`
        fill(plate, clamp01(rival.health / rival.maxHealth))
      } else showing.current[i] = false
      plate.style.opacity = showing.current[i] ? clamp(1.35 - Math.max(0, away) / 62, 0.25, 1).toFixed(2) : '0'
      const { attack } = rival
      const winding = wanted && attack !== null && isWindingUp(rival)
      const chest = winding ? show.locate({ ...spot, h: spot.h + 1.05 }) : null
      ring.style.opacity = chest ? '1' : '0'
      if (!chest || !attack) continue
      const left = 1 - attack.time / attack.move.windup
      ring.style.transform = `translate(${(chest.x * width).toFixed(1)}px, ${(chest.y * height).toFixed(1)}px) translate(-50%, -50%) scale(${(0.62 + left * 1.25).toFixed(3)})`
    }
  })
  return (
    <div className="plates" aria-hidden="true">
      {ROSTER.map(({ name, colors, style }, i) => (
        <div key={name} className={style === 'leader' ? 'plate leader' : 'plate'} ref={(element) => { plates.current[i] = element }} style={{ '--tone': colors[1] } as CSSProperties}>
          {name}
          <i />
        </div>
      ))}
      {ROSTER.map(({ name }, i) => <b key={name} ref={(element) => { rings.current[i] = element }} />)}
    </div>
  )
}

/** Lights up the side of the screen a swing is coming from. */
function EdgeWarning({ game }: Part) {
  const left = useRef<HTMLElement>(null)
  const right = useRef<HTMLElement>(null)
  useRaceEvent(game, (event) => {
    if (event.type !== 'tell') return
    const { race } = game
    const edge = race.rider(event.rider).x < race.player.x ? left : right
    edge.current?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0.35, offset: 0.5 }, { opacity: 0.9, offset: 0.7 }, { opacity: 0 }], { duration: 620 })
  })
  return (
    <div className="edges" aria-hidden="true">
      <i ref={left} />
      <b ref={right} />
    </div>
  )
}
