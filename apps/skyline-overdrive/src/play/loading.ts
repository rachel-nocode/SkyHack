import { Sound } from '../audio/sound'
import { FONT } from '../font'
import { loadArt } from '../render/art'
import { QUALITY, guessQuality, type Quality, type QualityId } from '../render/quality'
import { breathe, Game } from './game'
import { loadPreferences } from './scores'

function chooseQuality(): Quality {
  const asked = new URLSearchParams(location.search).get('quality') ?? loadPreferences().quality
  return asked && asked in QUALITY ? QUALITY[asked as QualityId] : guessQuality()
}

/** Gets everything ready, reporting how far along it is from 0 to 1. */
export async function loadGame(canvas: HTMLCanvasElement, progress: (share: number) => void): Promise<Game> {
  const loading = loadArt()
  // Signs, bike numbers and posters are painted with this font, so it has to be here first.
  await Promise.all(['600', '800', 'italic 800'].map((style) => document.fonts.load(`${style} 64px ${FONT}`))).catch(() => {})
  const art = await loading
  progress(0.15)
  await breathe()
  const sound = new Sound()
  await sound.prepare().catch((problem: unknown) => console.warn('No sound on this device.', problem))
  progress(0.4)
  await breathe()
  const game = new Game(canvas, chooseQuality(), art, sound)
  progress(0.6)
  await breathe()
  // The first road is laid behind the loading screen, together with everything that takes a moment the first time.
  await game.toTitle()
  progress(1)
  await breathe()
  game.run()
  return game
}
