/** Every model comes in a few versions, from the sharpest to the simplest. Which one to draw depends on how far away it is. */

/** How many times its own length away the next simpler model of a car or a truck takes over. */
export const VEHICLE_LENGTHS = [5, 15] as const

/**
 * The version for something this far away. `farthest` is where each version ends, and `level` the one it wears now:
 * the gap between the two limits stops it flickering back and forth.
 */
export function levelAt(distance: number, farthest: readonly number[], sharpest: number, level = sharpest): number {
  while (level < farthest.length && distance > farthest[level] * 1.08) level += 1
  while (level > sharpest && distance < farthest[level - 1] * 0.92) level -= 1
  return level
}
