import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/base.css'
import './ui/paper/paper.css'
import './ui/menus.css'
import './ui/story.css'
import './ui/title.css'
import './ui/hud/hud.css'
import './ui/hud/story-hud.css'
import './ui/board.css'
import { App } from './ui/app'
import { Board } from './ui/board'

const crowdScreen = window.location.hash === '#crowd'
window.addEventListener('hashchange', () => window.location.reload())
document.documentElement.classList.toggle('crowd', crowdScreen)

createRoot(document.getElementById('root')!).render(<StrictMode>{crowdScreen ? <Board /> : <App />}</StrictMode>)
