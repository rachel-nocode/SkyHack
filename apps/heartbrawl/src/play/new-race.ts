import { Race, type Ride } from '../sim/race'

/** A ride that nobody has seen before. */
export const newRace = (ride: Ride): Race => new Race(Math.floor(Math.random() * 1e9), ride)
