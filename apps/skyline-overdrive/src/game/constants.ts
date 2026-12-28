export const ROUND_SECONDS = 60
export const COUNTDOWN_SECONDS = 3
export const CHANNEL_NAME = 'skyline-overdrive-booth'
export const STORAGE_LIVE = 'skyline-overdrive-live'
export const STORAGE_SOUND = 'skyline-overdrive-sound'
export const STORAGE_SCORES_PREFIX = 'skyline-overdrive-daily-'
export const STORAGE_SEEDED_PREFIX = 'skyline-overdrive-seeded-'

export const ROAD_WIDTH = 16.4
export const LANE_WIDTH = 3.6
export const LANE_CENTERS = [-5.4, -1.8, 1.8, 5.4]
export const CHUNK_LENGTH = 42
export const CHUNK_COUNT = 10
export const BASE_SPEED = 46
export const NITRO_SPEED = 84
export const BRAKE_SPEED = 24
export const RIVAL_COUNT = 7

export const COLORS = {
  cyan: '#00AEEF',
  white: '#FFFFFF',
  obsidian: '#070B14',
  gold: '#F5C542',
  crimson: '#FF3B5C',
  dusk: '#FF8A4C',
} as const

export const SAMPLE_SCORES: Array<Omit<ScoreEntrySeed, 'id' | 'at'>> = [
  { tag: 'ACE', score: 21480, position: 1, kos: 6, nearMisses: 11, topSpeedMph: 186, rank: 'S+', sample: true },
  { tag: 'NYX', score: 18940, position: 1, kos: 5, nearMisses: 9, topSpeedMph: 181, rank: 'S', sample: true },
  { tag: 'KAI', score: 16220, position: 2, kos: 4, nearMisses: 8, topSpeedMph: 174, rank: 'S', sample: true },
  { tag: 'RIO', score: 13110, position: 3, kos: 3, nearMisses: 6, topSpeedMph: 168, rank: 'A', sample: true },
  { tag: 'ZEN', score: 10480, position: 4, kos: 2, nearMisses: 5, topSpeedMph: 159, rank: 'A', sample: true },
]

interface ScoreEntrySeed {
  id: string
  tag: string
  score: number
  position: number
  kos: number
  nearMisses: number
  topSpeedMph: number
  rank: 'S+' | 'S' | 'A' | 'B' | 'C'
  at: number
  sample?: boolean
}
