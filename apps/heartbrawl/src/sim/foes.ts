import { ROSTER, type Fighter } from './roster'

/** The boss sends everyone he has. This is who they are, from the first thug to the man himself. */

const bike = (over: Pick<Fighter, 'name' | 'style' | 'colors'> & Partial<Fighter>): Fighter => ({
  weapon: 'pipe', health: 58, weight: 0, guards: false, tell: 0.62, rest: 1.8, damage: 12, bounty: 800, minor: true, ...over,
})

export const RUNNER = bike({ name: 'Runner', style: 'brawler', health: 46, tell: 0.68, rest: 2.1, damage: 10, bounty: 700, colors: ['#d9a441', '#d8582e', '#3b332c'] })
export const BRUISER = bike({ name: 'Bruiser', style: 'brawler', health: 76, tell: 0.56, damage: 14, bounty: 900, colors: ['#7d3b2a', '#e8c27a', '#2c2624'] })
export const BOMBER = bike({ name: 'Bomber', style: 'bomber', health: 60, tell: 0.56, rest: 1.5, bounty: 1000, colors: ['#e9c62f', '#fff3c4', '#26251f'] })
export const LINK = bike({ name: 'Link', style: 'brawler', weapon: 'chain', health: 70, tell: 0.6, damage: 13, bounty: 1000, colors: ['#4c5a66', '#d7dde2', '#23282d'] })
export const MAUL = bike({
  name: 'Maul', style: 'rammer', weapon: 'hammer', health: 104, weight: 0.4, tell: 0.7, damage: 22, bounty: 1200, colors: ['#8a4b1f', '#f0a93a', '#2e2a27'],
})
export const RAZOR = bike({ name: 'Razor', style: 'brawler', weapon: 'blade', health: 84, guards: true, tell: 0.5, rest: 1.5, damage: 15, bounty: 1200, colors: ['#12323a', '#35f0d0', '#0f1c22'] })

const known = (name: string, over: Partial<Fighter> = {}): Fighter => {
  const rider = ROSTER.find((entry) => entry.name === name)
  if (!rider) throw new Error(`Nobody called ${name}`)
  return { ...rider, ...over }
}

/** Riders the hero used to share the road with. The same ones turn up in the quick race. */
export const SALT = known('Salt')
export const PEPPER = known('Pepper')
export const FLARE = known('Flare', { health: 116 })
export const ANVIL = known('Anvil')
export const VESPER = known('Vesper', { health: 210, tell: 0.46 })

export const CRUSHER: Fighter = {
  name: 'Crusher', style: 'crusher', ride: 'car', weapon: 'pipe', health: 230, weight: 1, guards: false,
  tell: 0.95, rest: 1.7, damage: 26, bounty: 2200, colors: ['#b8321c', '#ffb52e', '#efe2c6'],
}
export const HAULER: Fighter = {
  name: 'Hauler', style: 'hauler', ride: 'hauler', weapon: 'pipe', health: 240, weight: 1, guards: false,
  tell: 1.05, rest: 2.6, damage: 28, bounty: 2800, colors: ['#2f6f78', '#ffb52e', '#d8452a'],
}
/** The gang's boss, in the truck he had built for tonight. */
export const TOLLKEEPER: Fighter = {
  name: 'The Tollkeeper', style: 'warlord', ride: 'rig', weapon: 'pipe', health: 660, weight: 1, guards: false,
  tell: 0.95, rest: 1.8, damage: 34, bounty: 12000, colors: ['#5a1424', '#ffb02e', '#e9d6a8'],
}
