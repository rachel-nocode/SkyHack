import type { CSSProperties, JSX, Ref } from 'react'
import { POWER_ICONS, toneOf } from '../power-icons'
import type { WeaponId } from '../sim/moves'
import type { PowerId } from '../sim/powers'

/** Drawn for this game. Thick strokes, so they read at a glance and from across a room. */
const SHAPES = {
  pipe: <path d="M5 19 17.5 6.5M14.5 3.5l6 6M3.5 17.5l3 3" />,
  hammer: <path d="M4 20 13.5 10.5M10.8 7.2l6-3.7 3.7 3.7-3.7 6z" />,
  chain: <path d="M4.2 15.2a3.4 3.4 0 0 1 4.6-1.2 3.4 3.4 0 0 1 1.2 4.6 3.4 3.4 0 0 1-4.6 1.2 3.4 3.4 0 0 1-1.2-4.6M9.4 13.2l5-5M14 5.4A3.4 3.4 0 0 1 18.6 4.200a3.4 3.4 0 0 1 1.2 4.6 3.4 3.4 0 0 1-4.6 1.2A3.4 3.4 0 0 1 14 5.4" />,
  blade: <path d="M4 20l3.500-3.500M6 14l4 4M8.500 15.500 20 4l-1 6-7.500 7.500" />,
  kick: <path d="M7.500 3.500 9 13.500l8.500 2.700c1.700.6 3 1.700 3 3.300H4.500l.3-6.200L3.500 4M4.600 16h7" />,
  nitro: <path d="M13.500 2.500 5 13.500h5.500L9 21.500l9.500-12H13z" />,
  flame: <path d="M12.500 2.500c.300 4 5.500 6 5.500 11.500a6 6 0 0 1-12 0c0-2.400 1.100-4.200 2.600-5.500.100 1.700.700 2.800 1.700 3.500-.400-3.200.300-6.900 2.200-9.500z" />,
  brake: <path d="M5 8l7 7 7-7" />,
  pause: <path d="M8 5v14M16 5v14" />,
  sound: <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11" />,
  muted: <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5" />,
  crowd: <path d="M3.500 5h17v10.500h-17zM8 20h8M12 15.500V20" />,
} satisfies Record<WeaponId | string, JSX.Element>

/** A heart, 32 wide and 30 high. */
export const HEART = 'M16 28.500C7.500 22.200 2.500 17 2.500 10.600 2.500 6 6 2.700 10.100 2.700c2.500 0 4.700 1.200 5.900 3.200 1.200-2 3.400-3.200 5.900-3.200 4.100 0 7.600 3.300 7.600 7.900 0 6.400-5 11.600-13.500 17.900z'

export type IconName = keyof typeof SHAPES

/** One of the gang, in solid colour: a helmet, a car or a truck. Which one shows is up to `data-kind`. */
export function FoeIcon({ ref }: { ref: Ref<HTMLElement> }) {
  return (
    <i className="foe" ref={ref}>
      <svg viewBox="0 0 24 22" aria-hidden="true"><path d="M2.900 13.500C2.500 7 7.100 2.500 13 2.500c5 0 8.300 3.100 8.800 6.700l-9.600 1.200c-1.200.2-1.600 1.200-1.300 2.200l.7 2.200c.3.8 1 1.200 1.800 1.200h7.900l-.6 2.400c-.2.8-.8 1.200-1.600 1.200H8.500c-3.300 0-5.400-2.600-5.600-6.100z" /></svg>
      <svg viewBox="0 0 34 22" aria-hidden="true"><path d="M1.500 16.500v-4.200c0-1 .7-1.800 1.700-2l4.600-1 4-4.600c.6-.7 1.500-1.200 2.500-1.200h6.900c1 0 1.900.4 2.600 1.100l4.600 4.700 2.900.7c1 .2 1.700 1.100 1.700 2.100v4.400h-3.200a4.300 4.300 0 0 0-8.500 0h-8.600a4.300 4.300 0 0 0-8.500 0zM8.500 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm17 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" /></svg>
      <svg viewBox="0 0 40 22" aria-hidden="true"><path d="M1.500 2.500h22v14H12.800a4.300 4.300 0 0 0-8.500 0H1.500zM25 6h6.300c.8 0 1.500.4 2 1l4.200 5.200c.3.4.5.8.5 1.300v3h-2.300a4.300 4.300 0 0 0-8.500 0H25zM8.500 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm23 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" /></svg>
    </i>
  )
}

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  )
}

/** The same drawing that hangs over the road as neon. It knows its colour, for whoever wants to paint something with it. */
export function PowerIcon({ id }: { id: PowerId }) {
  return (
    <svg className="icon power-icon" viewBox="0 0 24 24" aria-hidden="true" style={{ '--tone': toneOf(id) } as CSSProperties}>
      <path d={POWER_ICONS[id].join('')} />
    </svg>
  )
}
