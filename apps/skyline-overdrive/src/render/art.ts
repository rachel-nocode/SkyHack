import type { Race } from '../sim/race'
import { MOODS, type CloudSheet } from './atmosphere'
import { sceneryFor } from './places'
import { loadBike, loadMachine, loadRider, loadTraffic, MACHINES, type MachineId, type MachineSculpture, type RiderSculpture, type Sculpture } from './sculptures'
import { Shelf } from './shelf'
import { loadSky, SKIES } from './skies'

/** What comes in when a ride needs it, or while nobody is waiting, so that the first ride can start sooner. */
interface Shelves {
  machines: Shelf<MachineId, MachineSculpture>
  skies: Shelf<CloudSheet, ImageBitmap>
}

/** Everything that was made ahead of time in `art/`. The bike, its rider and the traffic are in every ride. */
export interface Art extends Shelves {
  bike: Sculpture
  rider: RiderSculpture
  traffic: Sculpture
}

/** Gets what is in every ride, and whatever else the first one needs. */
export async function loadArt(first: Race): Promise<Art> {
  const shelves: Shelves = { machines: new Shelf(loadMachine), skies: new Shelf(loadSky) }
  const [bike, rider, traffic] = await Promise.all([loadBike(), loadRider(), loadTraffic(), bringFor(first, shelves)])
  return { bike, rider, traffic, ...shelves }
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
