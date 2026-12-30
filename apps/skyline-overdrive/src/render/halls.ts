import { downloadSheet } from './download'
import hospitalWalls from './halls/hospital.bin?url'
import hospitalLight from './halls/hospital.webp?url'
import { loadHall, type HallSculpture } from './sculptures'

/** Buildings to ride through. `art/halls.py` draws them, and works out how daylight and lamps bounce around inside. */
export type HallId = 'hospital'

export interface Hall extends HallSculpture {
  /** The light that falls on every spot, and below it how much of the sun gets in. */
  light: ImageBitmap
}

const FILES: Record<HallId, readonly [walls: string, light: string]> = { hospital: [hospitalWalls, hospitalLight] }
export const HALLS = Object.keys(FILES) as HallId[]

export async function bringHall(id: HallId): Promise<Hall> {
  const [walls, light] = FILES[id]
  const [shape, picture] = await Promise.all([loadHall(walls), downloadSheet(light)])
  return { ...shape, light: picture }
}
