import type { ScoreEntry } from './scores'

/** What the crowd's screen needs to know about the ride in progress. */
export interface LiveRide {
  riding: boolean
  score: number
  place: number
  mph: number
  knockouts: number
  /** How far through the course, from 0 to 1. */
  progress: number
  stretch: string
}

export type BoothMessage =
  | { type: 'ride'; ride: LiveRide }
  | { type: 'scores'; entries: ScoreEntry[]; newest?: string }

/**
 * Links the player's window to the crowd's window on the same machine.
 * No server and no Wi-Fi: browsers can talk between their own tabs.
 */
export class BoothLink {
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('skyline-overdrive-2')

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
