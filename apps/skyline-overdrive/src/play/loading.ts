import { Sound } from '../audio/sound'
import { FONT } from '../font'
import { bringAll, loadArt } from '../render/art'
import { QUALITY, guessQuality, type Quality, type QualityId } from '../render/quality'
import { AREAS, deliveryThrough } from '../sim/areas'
import { QUICK_RACE } from '../sim/quick-race'
import { Race } from '../sim/race'
import { firstRoad } from './dare'
import { breathe, Game } from './game'
import { loadPreferences } from './scores'

function chooseQuality(): Quality {
  const asked = new URLSearchParams(location.search).get('quality') ?? loadPreferences().quality
  return asked && asked in QUALITY ? QUALITY[asked as QualityId] : guessQuality()
}

/** Gets everything ready, reporting how far along it is from 0 to 1. */
export async function loadGame(canvas: HTMLCanvasElement, progress: (share: number) => void): Promise<Game> {
  const area = firstRoad()
  const loading = loadArt(new Race(1, area === null ? QUICK_RACE : deliveryThrough(AREAS[area])))
  // Signs, bike numbers and posters are painted with this font, so it has to be here first.
  const fonts = Promise.all(['600', '800', 'italic 800'].map((style) => document.fonts.load(`${style} 64px ${FONT}`))).catch(() => {})
  // Made while the models are on their way. Nobody has to wait for it, because it joins in whenever it is ready.
  const sound = new Sound()
  sound.prepare().catch((problem: unknown) => console.warn('No sound on this device.', problem))
  progress(0.15)
  await fonts
  const art = await loading
  progress(0.45)
  await breathe()
  const game = new Game(canvas, chooseQuality(), art, sound)
  progress(0.65)
  await breathe()
  // The first road is laid behind the loading screen, together with everything that takes a moment the first time.
  await game.toTitle()
  progress(1)
  await breathe()
  game.run()
  // For the rides that come later. Anything that gets lost on the way is asked for again when a ride needs it.
  bringAll(art).catch((problem: unknown) => console.warn('Some of the art is still missing.', problem))
  return game
}
