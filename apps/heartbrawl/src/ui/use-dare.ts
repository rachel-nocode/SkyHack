import { useMemo, useState } from 'react'
import type { Game } from '../play/game'
import { linkTo, writeRide } from '../play/ghost-link'
import { copy, handOver } from '../play/share'
import { clock } from './format'
import { useGameState } from './hooks'
import type { Choice } from './menu-list'
import type { Run } from './poster'

/** The link to a signed race, and the menu choice that sends it to a friend. Whoever opens it races against that ride. */
export function useDare(game: Game, run: Run | null): { link: string; choice: Choice } | null {
  const { device } = useGameState(game)
  const link = useMemo(() => run && linkTo(writeRide({ ...run.stats.recording, tag: run.tag })), [run])
  const [copied, setCopied] = useState(false)
  if (!run || !link) return null
  const sharing = device === 'touch' && typeof navigator.share === 'function'
  const send = async () => {
    game.sound.play('uiConfirm')
    setCopied(await handOver(sharing && { text: `Race my ghost. ${clock(run.stats.seconds)} to beat.`, url: link }, () => copy(link)))
  }
  return { link, choice: { label: copied ? 'Link copied' : 'Dare a friend', act: () => void send() } }
}
