import type { ScoreEntry } from '../play/scores'
import { ordinal, points } from './format'

export function ScoreTable({ entries, highlight = -1 }: { entries: readonly ScoreEntry[]; highlight?: number }) {
  return (
    <ol className="score-table">
      {entries.map((entry, i) => (
        <li key={entry.id} className={i === highlight ? 'you' : ''}>
          <span>{i + 1}</span>
          <strong>{entry.tag}{entry.sample && <small>sample</small>}</strong>
          <em>{entry.place}{ordinal(entry.place)}</em>
          <em>{entry.knockouts} KO</em>
          <b>{points(entry.score)}</b>
        </li>
      ))}
    </ol>
  )
}
