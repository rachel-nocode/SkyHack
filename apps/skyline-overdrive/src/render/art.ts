import { loadSculptures, type Sculptures } from './sculptures'
import { loadSkies, type SkySheets } from './skies'

/** Everything that was made ahead of time in `art/`. */
export interface Art {
  sculptures: Sculptures
  skies: SkySheets
}

export async function loadArt(): Promise<Art> {
  const [sculptures, skies] = await Promise.all([loadSculptures(), loadSkies()])
  return { sculptures, skies }
}
