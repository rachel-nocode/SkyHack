import { CHANNEL_NAME, STORAGE_LIVE } from './constants'
import type { LiveState, ScoreEntry } from './types'

export type BoothMessage =
  | { type: 'live'; payload: LiveState }
  | { type: 'idle'; payload: LiveState }
  | { type: 'scores'; payload: ScoreEntry[] }

let channel: BroadcastChannel | null = null

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!channel) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME)
    } catch {
      channel = null
    }
  }
  return channel
}

export function idleLiveState(): LiveState {
  return {
    playing: false,
    score: 0,
    position: 8,
    speedMph: 0,
    kos: 0,
    timeLeft: 0,
    tag: '',
    updatedAt: Date.now(),
  }
}

export function publishBooth(message: BoothMessage): void {
  const ch = getChannel()
  try {
    ch?.postMessage(message)
  } catch {
    // Ignore closed-channel races during booth resets.
  }
  try {
    localStorage.setItem(STORAGE_LIVE, JSON.stringify({ message, t: Date.now() }))
  } catch {
    // Storage can fail in private modes; BroadcastChannel still works.
  }
}

export function readLiveFallback(): BoothMessage | null {
  try {
    const raw = localStorage.getItem(STORAGE_LIVE)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { message?: BoothMessage }
    return parsed.message ?? null
  } catch {
    return null
  }
}

export function subscribeBooth(handler: (message: BoothMessage) => void): () => void {
  const ch = getChannel()
  const onMessage = (event: MessageEvent<BoothMessage>) => {
    if (event.data && typeof event.data === 'object' && 'type' in event.data) {
      handler(event.data)
    }
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_LIVE || !event.newValue) return
    try {
      const parsed = JSON.parse(event.newValue) as { message?: BoothMessage }
      if (parsed.message) handler(parsed.message)
    } catch {
      // Ignore malformed fallback payloads.
    }
  }
  ch?.addEventListener('message', onMessage)
  window.addEventListener('storage', onStorage)
  return () => {
    ch?.removeEventListener('message', onMessage)
    window.removeEventListener('storage', onStorage)
  }
}
