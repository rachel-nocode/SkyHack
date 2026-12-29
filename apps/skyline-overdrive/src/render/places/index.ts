import { DAWN } from '../../sim/areas/dawn'
import { GOLDEN } from '../../sim/areas/golden'
import { NEON } from '../../sim/areas/neon'
import { RUSTWORKS } from '../../sim/areas/rustworks'
import { THUNDERHEAD } from '../../sim/areas/thunderhead'
import { SKYLINE } from '../../sim/courses'
import type { Course } from '../../sim/track'
import { dawn } from './dawn'
import { golden } from './golden'
import { neon } from './neon'
import { rustworks } from './rustworks'
import type { Scenery } from './scenery'
import { skyline } from './skyline'
import { thunderhead } from './thunderhead'

/** What stands along each road. */
const SCENERY = new Map<Course, Scenery>([
  [SKYLINE, skyline], [GOLDEN.course, golden], [THUNDERHEAD.course, thunderhead], [RUSTWORKS.course, rustworks], [NEON.course, neon], [DAWN.course, dawn],
])

export function sceneryFor(course: Course): Scenery {
  const scenery = SCENERY.get(course)
  if (!scenery) throw new Error('Nobody has drawn this road yet.')
  return scenery
}
