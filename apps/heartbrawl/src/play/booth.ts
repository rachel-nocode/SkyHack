import { NAME } from '../name'
import type { OverdriveState } from '../sim/overdrive'
import type { StretchId } from '../sim/track'
import type { ScoreEntry } from './scores'

/** What the crowd's screen needs to know about the ride in progress. */
export interface LiveRide {
  riding: boolean
  score: number
  mph: number
  knockouts: number
  /** Only in the quick race. */
  place?: number
  /** Who they are up against: the ghost's three letters, how many seconds it is behind, and how far through the course. */
  ghost?: { tag: string; lead: number; progress: number }
  /** What is left in the box's battery, from 0 to 1. Only in the story. */
  charge?: number
  /** The ring the crowd can help to fill, from 0 to 1. */
  overdrive: { meter: number; state: OverdriveState }
  /** The stretch of road, and what the sign over it says. */
  stretch: StretchId
  road: string
  /** How far through the course, from 0 to 1, and where one stretch turns into the next. */
  progress: number
  marks: readonly number[]
}

export type BoothMessage =
  | { type: 'ride'; ride: LiveRide }
  | { type: 'scores'; entries: ScoreEntry[]; newest?: string }
  /** From the crowd's window to the player's: how loud it is over there, from 0 to 1. */
  | { type: 'cheer'; loudness: number }
  /** From the crowd's window, every second, for as long as it is open. */
  | { type: 'watching' }

/**
 * Links the player's window to the crowd's window on the same machine.
 * No server and no Wi-Fi: browsers can talk between their own tabs.
 */
export class BoothLink {
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME)

  send(message: BoothMessage): void {
    this.channel?.postMessage(message)
  }

  listen(handler: (message: BoothMessage) => void): () => void {
    const receive = (event: MessageEvent<BoothMessage>) => handler(event.data)
    this.channel?.addEventListener('message', receive)
    return () => this.channel?.removeEventListener('message', receive)
  }

  close(): void {
    this.channel?.close()
  }
}
