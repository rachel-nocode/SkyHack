import type { Area } from '../delivery'
import { Delivery } from '../delivery'
import type { PowerId } from '../powers'
import type { Kit, Ride } from '../race'
import { DAWN } from './dawn'
import { GOLDEN } from './golden'
import { NEON } from './neon'
import { RUSTWORKS } from './rustworks'
import { THUNDERHEAD } from './thunderhead'

/** The way to the hospital, one area after the other. */
export const AREAS: readonly Area[] = [GOLDEN, THUNDERHEAD, RUSTWORKS, NEON, DAWN]

/** What somebody brings to an area. */
export interface Luggage {
  /** What was picked at the gates before this one. */
  powers?: readonly PowerId[]
  /** How often the area was lost before. Every time makes the next try a little kinder. */
  losses?: number
  /** Only for riders who come straight from the area before. */
  kit?: Kit
}

/** The ride through one area. */
export const deliveryThrough = (area: Area, { powers, losses, kit }: Luggage = {}): Ride => ({ course: area.course, goal: () => new Delivery(area, losses), kit, powers })

/** The road behind the gate at the end of this one, unless it was the last. */
export const areaAfter = (area: Area): Area | undefined => AREAS[AREAS.indexOf(area) + 1]
