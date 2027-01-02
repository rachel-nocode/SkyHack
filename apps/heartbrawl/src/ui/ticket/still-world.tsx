import { photoFor } from '../../start-picture'
import { TITLE_PHOTOS } from '../backdrops'
import { useBeat } from './use-beat'
import { useLayout } from './use-layout'

/** A photo of the start screen that lies exactly where the real thing will be. In here, too, only the heart beats. */
export function StillWorld() {
  const layout = useLayout()
  const beat = useBeat()
  const { shape, heart, box, screen, aspect } = layout
  const { x, y, wide, high } = photoFor(layout, aspect)
  return (
    <>
      <img src={TITLE_PHOTOS[shape]} alt="" style={{ left: x * screen, top: y * screen, width: wide * screen, height: high * screen }} />
      <i className="heartbeat" style={{ ...beat, left: heart.x * screen, top: heart.y * screen, width: box * screen }} />
    </>
  )
}
