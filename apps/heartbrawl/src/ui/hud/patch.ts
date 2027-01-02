/** A patch of the screen with words on it, in pixels: its middle, its lower edge, half its width, and its height. */
export interface Patch {
  x: number
  y: number
  half: number
  tall: number
}

/** Where the headlines and the tips of this display are right now. */
export const patchesOf = (display: HTMLElement | null): Patch[] =>
  Array.from(display?.querySelectorAll('.callout, .coach > *') ?? [], (line) => {
    const { x, bottom, width, height } = line.getBoundingClientRect()
    return { x: x + width / 2, y: bottom, half: width / 2, tall: height }
  })

/** Whether there is room for these words next to the ones that are already there. */
export const isFree = (patch: Patch, taken: readonly Patch[]): boolean =>
  !taken.some(({ x, y, half, tall }) => Math.abs(patch.x - x) < patch.half + half && patch.y - y < patch.tall && y - patch.y < tall)
