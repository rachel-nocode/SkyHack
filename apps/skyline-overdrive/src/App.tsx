import { GameApp } from './components/GameApp'
import { LeaderboardView } from './components/LeaderboardView'

function isLeaderboardView(): boolean {
  const params = new URLSearchParams(window.location.search)
  return params.get('view') === 'leaderboard'
}

export default function App() {
  return isLeaderboardView() ? <LeaderboardView /> : <GameApp />
}
