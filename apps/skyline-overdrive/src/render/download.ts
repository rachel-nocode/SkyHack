/** Seconds to wait before asking again, for phones that lose their signal for a moment. */
const WAITS = [0.5, 1.5, 4]

/** Files that were asked for before anyone could use them, by address. */
const early = new Map<string, Promise<Uint8Array<ArrayBuffer>>>()

/** Starts on a file that somebody will want in a moment. */
export function prefetch(url: string): void {
  const file = get(url)
  // Whoever wants the file hears about the problem. Until then it is nobody's.
  file.catch(() => {})
  early.set(url, file)
}

/** Fetches one of the game's own files. */
export function download(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const file = early.get(url) ?? get(url)
  early.delete(url)
  return file
}

/** A picture that holds measurements instead of colours, so nothing may tidy it up on the way in. */
export async function downloadSheet(url: string): Promise<ImageBitmap> {
  const picture = new Blob([await download(url)], { type: 'image/webp' })
  return createImageBitmap(picture, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
}

async function get(url: string): Promise<Uint8Array<ArrayBuffer>> {
  // The one-file build folds everything into the page as text.
  if (url.startsWith('data:')) return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))
  for (const wait of WAITS) {
    try {
      return await ask(url)
    } catch {
      await new Promise((done) => setTimeout(done, wait * 1000))
    }
  }
  return ask(url)
}

async function ask(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`The file ${url} could not be loaded.`)
  return new Uint8Array(await answer.arrayBuffer())
}
