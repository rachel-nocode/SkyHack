export type Phase = 'attract' | 'countdown' | 'playing' | 'ended'

export type Rank = 'S+' | 'S' | 'A' | 'B' | 'C'

export interface HudState {
  timeLeft: number
  score: number
  position: number
  speedMph: number
  rpm: number
  nitro: number
  kos: number
  nearMisses: number
  strikeReady: boolean
  strikeSide: 'left' | 'right' | null
  callout: string
  boosting: boolean
}

export interface RoundStats {
  score: number
  rank: Rank
  position: number
  kos: number
  nearMisses: number
  topSpeedMph: number
}

export interface ScoreEntry {
  id: string
  tag: string
  score: number
  position: number
  kos: number
  nearMisses: number
  topSpeedMph: number
  rank: Rank
  at: number
  sample?: boolean
}

export interface LiveState {
  playing: boolean
  score: number
  position: number
  speedMph: number
  kos: number
  timeLeft: number
  tag: string
  updatedAt: number
}

export interface EngineCallbacks {
  onPhase: (phase: Phase, countdownValue?: number) => void
  onHud: (hud: HudState) => void
  onRoundEnd: (stats: RoundStats) => void
}

export interface OverdriveDebug {
  getPhase: () => Phase
  getHud: () => HudState
  getStats: () => RoundStats | null
  beginRound: () => void
  skipCountdown: () => void
  setNitro: (on: boolean) => void
  strike: (side?: 'left' | 'right') => void
  steer: (value: number) => void
  finishRound: () => void
  lineUpStrike: () => void
}
