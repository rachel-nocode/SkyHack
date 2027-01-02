import { useSyncExternalStore } from 'react'
import { layoutFor, type Layout } from '../../start-picture'

const onResize = (changed: () => void) => {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

export interface ScreenLayout extends Layout {
  /** How many pixels a screen height is. Everything else is measured in screen heights. */
  screen: number
  aspect: number
}

/** Where everything on the start screen goes. */
export function useLayout(): ScreenLayout {
  const wide = useSyncExternalStore(onResize, () => window.innerWidth)
  const high = useSyncExternalStore(onResize, () => window.innerHeight)
  const aspect = wide / high
  return { ...layoutFor(aspect), screen: high, aspect }
}
