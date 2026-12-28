import { useCallback, useEffect, useRef, useState } from 'react'
import { audio } from '../game/audio'
import { publishBooth } from '../game/broadcast'
import { GameEngine } from '../game/engine'
import { formatMph, formatScore, sanitizeTag } from '../game/ranks'
import {
  dailyTopScore,
  loadSoundEnabled,
  saveDailyScore,
  saveSoundEnabled,
} from '../game/storage'
import type { HudState, Phase, RoundStats } from '../game/types'

const EMPTY_HUD: HudState = {
  timeLeft: 60,
  score: 0,
  position: 8,
  speedMph: 0,
  rpm: 0,
  nitro: 1,
  kos: 0,
  nearMisses: 0,
  strikeReady: false,
  strikeSide: null,
  callout: '',
  boosting: false,
}

export function GameApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const tagRef = useRef<HTMLInputElement | null>(null)
  const touchX = useRef<number | null>(null)
  const [phase, setPhase] = useState<Phase>('attract')
  const [countdown, setCountdown] = useState(3)
  const [hud, setHud] = useState<HudState>(EMPTY_HUD)
  const [stats, setStats] = useState<RoundStats | null>(null)
  const [soundOn, setSoundOn] = useState(() => loadSoundEnabled())
  const [topScore, setTopScore] = useState(() => dailyTopScore())
  const [tag, setTag] = useState('AAA')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    audio.setEnabled(soundOn)
    saveSoundEnabled(soundOn)
  }, [soundOn])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new GameEngine(canvas, {
      onPhase: (next, value) => {
        setPhase(next)
        if (typeof value === 'number') setCountdown(value)
      },
      onHud: setHud,
      onRoundEnd: (round) => {
        setStats(round)
        setSaved(false)
        setTag('AAA')
      },
    })
    engineRef.current = engine
    engine.start()

    const onResize = () => engine.resize()
    const onKeyDown = (event: KeyboardEvent) => {
      engine.setKey(event.code, true)
      if (event.code === 'Space') {
        event.preventDefault()
        engine.requestStrike()
      }
      if (event.code === 'KeyJ') engine.requestStrike('left')
      if (event.code === 'KeyK') engine.requestStrike('right')
    }
    const onKeyUp = (event: KeyboardEvent) => engine.setKey(event.code, false)
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1
      engine.setMouseSteer(nx)
    }
    const onPointerDown = (event: PointerEvent) => {
      audio.unlock()
      if (event.button === 2) {
        engine.setKey('ShiftLeft', true)
        return
      }
      if (event.pointerType !== 'mouse') {
        touchX.current = event.clientX
      }
      if (engine.getPhase() === 'playing') engine.requestStrike()
    }
    const onPointerUp = (event: PointerEvent) => {
      if (event.button === 2) engine.setKey('ShiftLeft', false)
      touchX.current = null
    }
    const onTouchMove = (event: PointerEvent) => {
      if (touchX.current === null) return
      const dx = (event.clientX - touchX.current) / 80
      engine.setMouseSteer(dx)
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointermove', onTouchMove)

    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointermove', onTouchMove)
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  const unlockAudio = useCallback(() => {
    audio.unlock()
  }, [])

  const startRun = useCallback(() => {
    unlockAudio()
    audio.ui()
    setStats(null)
    setSaved(false)
    engineRef.current?.beginRound()
  }, [unlockAudio])

  const saveTag = useCallback(() => {
    if (!stats || saved) return
    const clean = sanitizeTag(tag) || 'AAA'
    setTag(clean)
    const scores = saveDailyScore({
      tag: clean,
      score: stats.score,
      position: stats.position,
      kos: stats.kos,
      nearMisses: stats.nearMisses,
      topSpeedMph: stats.topSpeedMph,
      rank: stats.rank,
    })
    publishBooth({ type: 'scores', payload: scores })
    setTopScore(dailyTopScore())
    setSaved(true)
    audio.ui()
  }, [saved, stats, tag])

  const nextPlayer = useCallback(() => {
    if (stats && !saved) saveTag()
    unlockAudio()
    audio.ui()
    engineRef.current?.resetToAttract()
    setStats(null)
    setSaved(false)
    setTag('AAA')
    setHud(EMPTY_HUD)
    setTopScore(dailyTopScore())
  }, [saveTag, saved, stats, unlockAudio])

  const openBooth = useCallback(() => {
    unlockAudio()
    audio.ui()
    const url = new URL(window.location.href)
    url.searchParams.set('view', 'leaderboard')
    window.open(url.toString(), 'skyline-overdrive-booth', 'popup=yes,width=1280,height=800')
  }, [unlockAudio])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (phase === 'attract' && (event.code === 'Enter')) {
        event.preventDefault()
        startRun()
      }
      if (phase === 'ended') {
        if (event.code === 'Enter') {
          event.preventDefault()
          if (!saved) saveTag()
          else nextPlayer()
        }
        if (event.code === 'KeyR' && document.activeElement !== tagRef.current) {
          event.preventDefault()
          nextPlayer()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nextPlayer, phase, saveTag, saved, startRun])

  useEffect(() => {
    if (phase === 'ended') {
      tagRef.current?.focus()
      tagRef.current?.select()
    }
  }, [phase])

  const playing = phase === 'playing' || phase === 'countdown'
  const rpmSegs = 12

  return (
    <div
      className={`shell ${playing ? 'is-playing' : ''}`}
      onPointerDown={unlockAudio}
      onContextMenu={(event) => event.preventDefault()}
    >
      <canvas ref={canvasRef} className="stage" />

      {phase === 'attract' && (
        <section className="overlay start-screen">
          <p className="eyebrow">CLOUD9 × JETBRAINS · EVENT MINI GAME</p>
          <h1>
            SKYLINE
            <span>OVERDRIVE</span>
          </h1>
          <p className="tagline">60 seconds. Carve. Boost. KO the pack. Take P1.</p>
          <div className="top-badge">
            <span>DAILY TOP</span>
            <strong>{formatScore(topScore)}</strong>
          </div>
          <button type="button" className="btn primary" onClick={startRun}>
            PLAY (60S)
          </button>
          <p className="hint">A/D STEER · W NITRO · SPACE STRIKE · S BRAKE</p>
          <div className="start-actions">
            <button type="button" className="btn ghost" onClick={openBooth}>
              Open Booth Display
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                unlockAudio()
                setSoundOn((value) => !value)
              }}
            >
              Sound {soundOn ? 'On' : 'Off'}
            </button>
          </div>
        </section>
      )}

      {phase === 'countdown' && (
        <div className="countdown" aria-live="polite">
          {countdown}
        </div>
      )}

      {playing && (
        <header className="hud race-hud">
          <div className="hud-block">
            <span>POS</span>
            <strong>P{hud.position}</strong>
          </div>
          <div className="hud-block rpm-block">
            <span>RPM / NITRO</span>
            <div className="rpm">
              {Array.from({ length: rpmSegs }, (_, i) => {
                const lit = hud.rpm > i / rpmSegs
                const nitroLit = hud.nitro > i / rpmSegs
                return <i key={i} className={`${lit ? 'on' : ''} ${nitroLit ? 'nitro' : ''}`} />
              })}
            </div>
          </div>
          <div className="hud-block">
            <span>SPEED</span>
            <strong>{formatMph(hud.speedMph)}<small>mph</small></strong>
          </div>
          <div className="hud-block">
            <span>KO</span>
            <strong>{hud.kos}</strong>
          </div>
          <div className="hud-block">
            <span>TIME</span>
            <strong className={hud.timeLeft <= 10 ? 'warn' : ''}>{hud.timeLeft.toFixed(1)}</strong>
          </div>
        </header>
      )}

      {phase === 'playing' && hud.strikeReady && (
        <div className="strike-prompt">STRIKE! {hud.strikeSide?.toUpperCase()}</div>
      )}
      {hud.callout && <div className="callout">{hud.callout}</div>}
      {hud.boosting && phase === 'playing' && <div className="boost-flag">NITRO</div>}

      {phase === 'ended' && stats && (
        <section className="overlay end-screen">
          <p className="eyebrow">SPRINT COMPLETE</p>
          <div className={`rank-badge rank-${stats.rank.replace('+', 'plus')}`}>{stats.rank}</div>
          <h2>P{stats.position}</h2>
          <p className="final-score">{formatScore(stats.score)}</p>
          <div className="stat-grid">
            <div><span>KOS</span><strong>{stats.kos}</strong></div>
            <div><span>NEAR MISS</span><strong>{stats.nearMisses}</strong></div>
            <div><span>TOP SPEED</span><strong>{formatMph(stats.topSpeedMph)} mph</strong></div>
            <div><span>RANK</span><strong>{stats.rank}</strong></div>
          </div>
          <label className="tag-entry">
            ARCADE TAG
            <input
              ref={tagRef}
              value={tag}
              maxLength={3}
              spellCheck={false}
              autoCapitalize="characters"
              onChange={(event) => {
                setSaved(false)
                setTag(sanitizeTag(event.target.value))
              }}
            />
          </label>
          <div className="end-actions">
            <button type="button" className="btn ghost" onClick={saveTag} disabled={saved}>
              {saved ? 'SAVED' : 'SAVE TAG'}
            </button>
            <button type="button" className="btn primary" onClick={nextPlayer}>
              NEXT PLAYER
            </button>
          </div>
          <p className="hint">ENTER TO SAVE · R FOR NEXT PLAYER</p>
        </section>
      )}
    </div>
  )
}
