import { useEffect, useState } from 'react'
import type { Game } from '../play/game'
import { canShare, download, share } from '../play/share'
import type { Photo } from '../render/photo'
import { useGameState } from './hooks'
import type { Choice } from './menu-list'
import { drawPoster, posterName, type Run } from './poster'

export interface Poster {
  file: File
  url: string
}

/** Draws the poster once and keeps it as a picture file, ready before anyone asks to share it. */
function usePicture(photo: Photo | null, run: Run | null): Poster | null {
  const [poster, setPoster] = useState<Poster | null>(null)
  useEffect(() => {
    if (!photo || !run) return
    let url = ''
    let unwanted = false
    drawPoster(photo, run).toBlob((picture) => {
      if (!picture || unwanted) return
      url = URL.createObjectURL(picture)
      setPoster({ url, file: new File([picture], posterName(run), { type: picture.type }) })
    }, 'image/jpeg', 0.92)
    return () => {
      unwanted = true
      URL.revokeObjectURL(url)
    }
  }, [photo, run])
  return poster
}

/** The poster of a signed race, and the menu choice that takes it home. Null when there is no photo to make one from. */
export function usePoster(game: Game, run: Run | null): { picture: Poster | null; choice: Choice } | null {
  const { photo, device } = useGameState(game)
  const picture = usePicture(photo, run)
  const [saved, setSaved] = useState(false)
  if (!photo || !run) return null
  const sharing = device === 'touch' && canShare()
  const takeHome = async () => {
    if (!picture) return
    game.sound.play('uiConfirm')
    try {
      if (sharing) return await share(picture.file)
    } catch (problem) {
      console.warn('The share menu would not open, so the poster is saved instead.', problem)
    }
    download(picture.file)
    setSaved(true)
  }
  return { picture, choice: { label: sharing ? 'Share' : saved ? 'Saved' : 'Save poster', act: () => void takeHome() } }
}
