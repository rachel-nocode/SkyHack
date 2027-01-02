import { PULSE } from './sim/delivery'

/**
 * The start screen is one picture: the box with the heart, very close, and a paper ticket tied to it. It is composed
 * twice, for wide screens and for tall ones. The camera, the photo that shows until the game is here, and the ticket
 * all take their places from this file.
 */

export type Shape = 'wide' | 'tall'

/** Screens of this shape and narrower ones get the tall picture. The menus turn over at the same shape. */
const TURNS_TALL = 23 / 20

export const shapeOf = (aspect: number): Shape => (aspect <= TURNS_TALL ? 'tall' : 'wide')

/** Where the camera hangs, in metres behind the middle of the bike, to the right of it and above the road, and where it looks, in radians to the right and down. */
export interface Hang { behind: number; right: number; high: number; turn: number; dip: number }

export const HANGS: Record<Shape, Hang> = {
  // Past the rider's elbow, over the city. There is room for the ticket on the right.
  wide: { behind: 1.44, right: -0.06, high: 1.14, turn: 0.5061, dip: 0.1284 },
  // Straight from behind, with the ticket hanging under the box.
  tall: { behind: 1.42, right: 0, high: 1.36, turn: 0, dip: 0.548 },
}

/** How wide the box looks from there: its width on screen, over how far away the screen would have to be. */
const SEEN: Record<Shape, number> = { wide: 0.7071, tall: 0.5712 }

/** How many units of its own the ticket is wide and high. Everything on it is measured in those. */
export const TICKET: Record<Shape, { wide: number; high: number }> = { wide: { wide: 776, high: 478 }, tall: { wide: 348, high: 364 } }

/** Where the eyelet is on the ticket. It hangs there, so this is the one point on it that never moves. */
export const EYELET: Record<Shape, { x: number; y: number }> = { wide: { x: 53, y: 239 }, tall: { x: 174, y: 33 } }

/** Where everything goes, measured from the top left in screen heights. */
export interface Layout {
  shape: Shape
  /** The middle of the heart, and how wide the box around it is. */
  heart: { x: number; y: number }
  box: number
  /** The corner of the ticket before it is tilted, and how big one of its units is. */
  ticket: { x: number; y: number; unit: number }
}

/** The line of small print at the bottom of tall screens. */
const SMALL_PRINT = 0.086

export function layoutFor(aspect: number): Layout {
  const shape = shapeOf(aspect)
  const { wide, high } = TICKET[shape]
  if (shape === 'wide') {
    const heart = { x: 0.28 * aspect, y: 0.4 }
    const box = Math.min(0.4 * aspect, 0.711)
    const x = heart.x + 0.522 * box
    const unit = Math.min((0.974 * aspect - x) / wide, 1 / 640)
    return { shape, heart, box, ticket: { x, y: heart.y - 140 * unit, unit } }
  }
  const unit = Math.min((0.9 * aspect) / wide, 0.53 / high)
  const box = Math.min(0.66 * aspect, 0.385)
  // Whatever is left over goes above the box, where the rider is, and between the box and the ticket.
  const spare = 1 - SMALL_PRINT - high * unit - box / 1.5
  return {
    shape, box, heart: { x: aspect / 2, y: spare * 0.72 + box * 0.41 },
    ticket: { x: (aspect - wide * unit) / 2 - 6 * unit, y: 1 - SMALL_PRINT - high * unit, unit },
  }
}

/** How much of the world the lens sees from top to bottom, in degrees, so that the box is as wide as it should be. */
export const fieldOfView = ({ shape, box }: Layout): number => (2 * Math.atan(SEEN[shape] / (2 * box)) * 180) / Math.PI

/** What the two photos of this picture show around the middle of the heart, in widths of the box. That is more than any screen needs. */
const PHOTOS: Record<Shape, { left: number; right: number; up: number; down: number }> = {
  wide: { left: 0.99, right: 2.55, up: 0.88, down: 1.32 },
  tall: { left: 1.52, right: 1.52, up: 1.35, down: 2.45 },
}

/** Where the photo has to go to lie exactly over the picture, in screen heights. On a screen of a very odd shape it grows until it covers all of it. */
export function photoFor({ shape, heart, box }: Layout, aspect: number): { x: number; y: number; wide: number; high: number } {
  const { left, right, up, down } = PHOTOS[shape]
  const width = Math.max(box, heart.x / left, (aspect - heart.x) / right, heart.y / up, (1 - heart.y) / down)
  return { x: heart.x - left * width, y: heart.y - up * width, wide: (left + right) * width, high: (up + down) * width }
}

/** Seconds from one heartbeat to the next while nothing is wrong yet. */
export const BEAT = 60 / PULSE.full

/** How far into a beat the heart is, from 0 to 1. It goes by the page's own clock, so that the picture and the ticket keep time with each other. */
export const pulseNow = (): number => (performance.now() / 1000 / BEAT) % 1
