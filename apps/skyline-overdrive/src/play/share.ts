/** Ways to get a picture out of the game and into someone's hands. */

/** True where the device can hand a picture straight to other apps, the way phones do. */
export function canShare(): boolean {
  const trial = new File([], 'poster.jpg', { type: 'image/jpeg' })
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [trial] })
}

/** Opens the share menu. Closing it without picking anything is fine. */
export async function share(file: File): Promise<void> {
  try {
    await navigator.share({ files: [file] })
  } catch (problem) {
    if ((problem as DOMException).name !== 'AbortError') throw problem
  }
}

/** Puts the picture in the downloads folder. */
export function download(file: File): void {
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  // Some browsers only start reading the file a moment later.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
