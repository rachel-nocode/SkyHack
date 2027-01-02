/** What this machine remembers between visits. It never leaves the machine, so a booth needs no internet. */

/** The game's first name. It stays, because a new one would make everybody start over. */
const PREFIX = 'skyline-overdrive-2:'

/** Private windows can refuse to save. Then everything lasts until the page closes. */
const unsaved = new Map<string, string>()

export function recall<T>(key: string): T | null {
  try {
    const raw = unsaved.get(key) ?? localStorage.getItem(PREFIX + key)
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    // Blocked storage or damaged data: carry on as if nothing was saved.
    return null
  }
}

export function remember(key: string, value: unknown): void {
  const text = JSON.stringify(value)
  try {
    localStorage.setItem(PREFIX + key, text)
  } catch {
    unsaved.set(key, text)
  }
}
