import type { Area } from '../delivery'
import { Delivery } from '../delivery'
import type { Ride } from '../race'
import { DAWN } from './dawn'
import { GOLDEN } from './golden'
import { NEON } from './neon'
import { RUSTWORKS } from './rustworks'
import { THUNDERHEAD } from './thunderhead'

/** The way to the hospital, one area after the other. */
export const AREAS: readonly Area[] = [GOLDEN, THUNDERHEAD, RUSTWORKS, NEON, DAWN]

/** The ride through one area. Every time it was lost before makes this try a little kinder. */
export const deliveryThrough = (area: Area, losses = 0): Ride => ({ course: area.course, goal: () => new Delivery(area, losses) })
