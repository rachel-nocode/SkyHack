/** Fetches one of the game's own files. The one-file build folds them into the page as text, and those need no fetching. */
export async function download(url: string): Promise<Uint8Array<ArrayBuffer>> {
  if (url.startsWith('data:')) return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`The file ${url} could not be loaded.`)
  return new Uint8Array(await answer.arrayBuffer())
}
