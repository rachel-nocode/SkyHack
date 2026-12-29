import type { JSX } from 'react'
import type { WeaponId } from '../sim/moves'

/** Drawn for this game. Thick strokes, so they read at a glance and from across a room. */
const SHAPES = {
  pipe: <path d="M5 19 17.5 6.5M14.5 3.5l6 6M3.5 17.5l3 3" />,
  hammer: <path d="M4 20 13.5 10.5M10.8 7.2l6-3.7 3.7 3.7-3.7 6z" />,
  chain: <path d="M4.2 15.2a3.4 3.4 0 0 1 4.6-1.2 3.4 3.4 0 0 1 1.2 4.6 3.4 3.4 0 0 1-4.6 1.2 3.4 3.4 0 0 1-1.2-4.6M9.4 13.2l5-5M14 5.4A3.4 3.4 0 0 1 18.6 4.200a3.4 3.4 0 0 1 1.2 4.6 3.4 3.4 0 0 1-4.6 1.2A3.4 3.4 0 0 1 14 5.4" />,
  blade: <path d="M4 20l3.500-3.500M6 14l4 4M8.500 15.500 20 4l-1 6-7.500 7.500" />,
  kick: <path d="M7.500 3.500 9 13.500l8.500 2.700c1.700.6 3 1.700 3 3.300H4.500l.3-6.200L3.500 4M4.600 16h7" />,
  nitro: <path d="M13.500 2.500 5 13.500h5.500L9 21.500l9.500-12H13z" />,
  brake: <path d="M5 8l7 7 7-7" />,
  pause: <path d="M8 5v14M16 5v14" />,
  sound: <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11" />,
  muted: <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5" />,
  crowd: <path d="M3.500 5h17v10.500h-17zM8 20h8M12 15.500V20" />,
} satisfies Record<WeaponId | string, JSX.Element>

export type IconName = keyof typeof SHAPES

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  )
}
