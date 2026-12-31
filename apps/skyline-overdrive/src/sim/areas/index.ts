import type { Area } from '../delivery'
import { Delivery } from '../delivery'
import type { Kit, Ride } from '../race'
import { DAWN } from './dawn'
import { GOLDEN } from './golden'
import { NEON } from './neon'
import { RUSTWORKS } from './rustworks'
import { THUNDERHEAD } from './thunderhead'

/** The way to the hospital, one area after the other. */
export const AREAS: readonly Area[] = [GOLDEN, THUNDERHEAD, RUSTWORKS, NEON, DAWN]

/** The ride through one area. Every time it was lost before makes this try a little kinder. The kit is for riders who come straight from the area before. */
export const deliveryThrough = (area: Area, losses = 0, kit?: Kit): Ride => ({ course: area.course, goal: () => new Delivery(area, losses), kit })

/** The road behind the gate at the end of this one, unless it was the last. */
export const areaAfter = (area: Area): Area | undefined => AREAS[AREAS.indexOf(area) + 1]
