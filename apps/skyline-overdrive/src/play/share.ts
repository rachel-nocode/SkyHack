/** Ways to get a picture or a link out of the game and into someone's hands. */

/** True where the device can hand a picture straight to other apps, the way phones do. */
export function canShare(): boolean {
  const trial = new File([], 'poster.jpg', { type: 'image/jpeg' })
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [trial] })
}

/** Opens the share menu. Where there is nothing to share, or no menu to open, the other way has to do. True if it did. */
export async function handOver(what: ShareData | false, otherwise: () => void | Promise<void>): Promise<boolean> {
  try {
    if (what) {
      await navigator.share(what)
      return false
    }
  } catch (problem) {
    // Closing the menu without picking anything is fine.
    if ((problem as DOMException).name === 'AbortError') return false
    console.warn('The share menu would not open.', problem)
  }
  await otherwise()
  return true
}

/** Puts the picture in the downloads folder. */
export function download(file: File): void {
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  // Some browsers only start reading the file a moment later.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Puts a text where the next paste finds it. */
export async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // A page inside another page may not touch the clipboard. What is selected can always be copied.
    const box = Object.assign(document.createElement('textarea'), { value: text })
    document.body.append(box)
    box.select()
    document.execCommand('copy')
    box.remove()
  }
}
