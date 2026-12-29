import type { Race } from '../sim/race'
import { MOODS, type CloudSheet } from './atmosphere'
import { sceneryFor } from './places'
import { loadBike, loadMachine, loadRider, MACHINES, type MachineId, type MachineSculpture, type RiderSculpture, type Sculpture } from './sculptures'
import { Shelf } from './shelf'
import { loadSky, SKIES } from './skies'

/** What comes in when a ride needs it, or while nobody is waiting, so that the first ride can start sooner. */
interface Shelves {
  machines: Shelf<MachineId, MachineSculpture>
  skies: Shelf<CloudSheet, ImageBitmap>
}

/** Everything that was made ahead of time in `art/`. The bike and its rider are in every ride. */
export interface Art extends Shelves {
  bike: Sculpture
  rider: RiderSculpture
}

/** Gets the bike, its rider, and whatever else the first ride needs. */
export async function loadArt(first: Race): Promise<Art> {
  const shelves: Shelves = { machines: new Shelf(loadMachine), skies: new Shelf(loadSky) }
  const [bike, rider] = await Promise.all([loadBike(), loadRider(), bringFor(first, shelves)])
  return { bike, rider, ...shelves }
}

/** Waits for anything this ride needs that is not here yet. */
export async function bringFor({ goal, track }: Race, { machines, skies }: Shelves): Promise<void> {
  const rides = goal.lineup.flat().flatMap(({ ride = 'bike' }) => (ride === 'bike' ? [] : ride))
  const sheets = sceneryFor(track.course).moods.map(({ mood }) => MOODS[mood].clouds)
  await Promise.all([machines.bring(rides), skies.bring(sheets)])
}

export async function bringAll({ machines, skies }: Shelves): Promise<void> {
  await Promise.all([machines.bring(MACHINES), skies.bring(SKIES)])
}
