import { useEffect } from 'react'
import type { Game } from '../play/game'
import { posterWords, type Run } from './poster'

/** The finished poster, slapped onto the screen. The frame keeps its place while the picture is being made. */
export function PosterCard({ game, run, url }: { game: Game; run: Run; url?: string }) {
  useEffect(() => {
    if (url) game.sound.play('uiStamp')
  }, [game, url])
  const { tag, place, ordinal, time } = posterWords(run)
  return <figure className="poster">{url && <img src={url} alt={`Your poster: ${tag}, ${place}${ordinal.toLowerCase()}, ${time}`} />}</figure>
}
