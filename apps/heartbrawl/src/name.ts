/** One word, in two halves for wherever it is big enough to stand in two lines. */
export const HALVES = ['Heart', 'Brawl'] as const

/** What the game is called, and where it lives. The screens, the poster, saved files and the page's own head all take it from here. */
export const NAME = HALVES.join('')
export const HOME = 'https://heartbrawl.vercel.app/'
