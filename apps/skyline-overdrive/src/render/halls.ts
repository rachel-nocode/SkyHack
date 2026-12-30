import { downloadSheet } from './download'
import hospitalWalls from './halls/hospital.bin?url'
import hospitalLight from './halls/hospital.webp?url'
import { loadHall, loadStaff, type HallSculpture, type Sculpture } from './sculptures'

/** Buildings to ride through. `art/halls.py` draws them, and works out how daylight and lamps bounce around inside. */
export type HallId = 'hospital'

export interface Hall extends HallSculpture {
  /** The light that falls on every spot, and below it how much of the sun gets in. */
  light: ImageBitmap
  /** Whoever waits inside, and what they brought. */
  people: Sculpture
}

const FILES: Record<HallId, { walls: string; light: string; people: () => Promise<Sculpture> }> = {
  hospital: { walls: hospitalWalls, light: hospitalLight, people: loadStaff },
}
export const HALLS = Object.keys(FILES) as HallId[]

export async function bringHall(id: HallId): Promise<Hall> {
  const files = FILES[id]
  const [shape, light, people] = await Promise.all([loadHall(files.walls), downloadSheet(files.light), files.people()])
  return { ...shape, light, people }
}
