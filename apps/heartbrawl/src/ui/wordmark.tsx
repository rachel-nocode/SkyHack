import { HALVES, NAME } from '../name'

/** The name of the game. Both halves are exactly as wide as the line that it is given (--line). */
export function Wordmark() {
  return <h1 className="wordmark worn" aria-label={NAME}>{HALVES.map((half) => <span key={half}>{half}</span>)}</h1>
}
