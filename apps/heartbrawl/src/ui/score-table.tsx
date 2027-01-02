import type { ScoreEntry } from '../play/scores'
import { ordinal, points } from './format'

/** The best of the day, and below them whoever has just finished, however far down that is. */
export function ScoreTable({ entries, best, newest }: { entries: readonly ScoreEntry[]; best: number; newest?: string }) {
  const lines = entries.map((entry, i) => ({ entry, position: i + 1 })).filter(({ entry, position }) => position <= best || entry.id === newest)
  return (
    <ol className="score-table">
      {lines.map(({ entry, position }) => (
        <li key={entry.id} className={entry.id === newest ? 'you' : ''}>
          <span>{position}</span>
          <strong>{entry.tag}{entry.sample && <small>sample</small>}</strong>
          <em>{entry.place}{ordinal(entry.place)}</em>
          <em>{entry.knockouts} KO</em>
          <b>{points(entry.score)}</b>
        </li>
      ))}
    </ol>
  )
}
