import { prefetch } from '../render/download'
import bikeFile from '../render/sculptures/bike.bin?url'
import riderFile from '../render/sculptures/rider.bin?url'

/** Asks for the two biggest files right away, while the code that reads them is still on its way. */
export function prefetchModels(): void {
  for (const file of [bikeFile, riderFile]) prefetch(file)
}
