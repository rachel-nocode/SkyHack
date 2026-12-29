import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/base.css'
import './ui/menus.css'
import './ui/hud.css'
import './ui/board.css'
import { App } from './ui/app'
import { Board } from './ui/board'

const crowdScreen = new URLSearchParams(window.location.search).get('view') === 'leaderboard'
document.documentElement.classList.toggle('crowd', crowdScreen)

createRoot(document.getElementById('root')!).render(<StrictMode>{crowdScreen ? <Board /> : <App />}</StrictMode>)
