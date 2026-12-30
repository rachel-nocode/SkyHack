import { SKYLINE } from '../sim/courses'
import { ACROSS, ALONG, notesIn, type GhostRide } from '../sim/ghost'
import { Packer, Unpacker, type Squeeze } from './squeeze'
import { isTag, LETTERS, TAG_LENGTH } from './tag'

/**
 * A ride that fits into a link. Whoever opens the link races against it, and no server is needed:
 * the link holds the ride, the time it took and three letters. It says nothing else about anyone.
 */

/** Where the game lives. The link has to lead somewhere a phone can go, whichever machine it was made on. */
const HOME = 'https://skyline-overdrive.vercel.app/'

/** Letters and numbers only. Codes that get scanned hold more of those than of anything else. */
const DIGITS = 36
const SEAL_LENGTH = 3
/** The biggest jump between two notes is under 2 to the power of this. */
const JUMP_BITS = 11

/** What a ride is no good without. After a change to any of it, older links turn themselves down. */
const { length, bends, gaps, ramps } = SKYLINE
const ROAD = JSON.stringify([length, bends, gaps, ramps])

/** The link to a ride that has been written down. */
export const linkTo = (text: string): string => `${HOME}#${text}`

export function writeRide(ride: GhostRide): string {
  const packer = new Packer()
  dictate(packer, ride)
  const body = toText(packer.finish())
  return seal(body) + body
}

/** Null for anything that is not a whole ride along today's road. */
export function readRide(text: string): GhostRide | null {
  const clean = text.toUpperCase()
  const body = clean.slice(SEAL_LENGTH)
  if (!/^[0-9A-Z]{9,4000}$/.test(clean) || !clean.startsWith(seal(body))) return null
  const ride = dictate(new Unpacker(toBytes(body)))
  // Anyone can write a link by hand, so being sealed is not enough.
  const onTheRoad = ride.along.every((note) => note >= 0 && note * ALONG.step < length + 200)
  return isTag(ride.tag) && onTheRoad ? ride : null
}

/**
 * Goes through a ride question by question. A packer is told all the answers and an unpacker finds
 * them out, so writing and reading can never disagree.
 */
function dictate(squeeze: Squeeze, ride?: GhostRide): GhostRide {
  const number = (bits: number, wanted = 0): number => {
    let value = 0
    for (let i = bits - 1; i >= 0; i -= 1) value = value * 2 + Number(squeeze.ask('number', ((wanted >> i) & 1) === 1))
    return value
  }
  const letter = (i: number) => LETTERS[number(5, ride && LETTERS.indexOf(ride.tag[i]))] ?? '?'
  const tag = Array.from({ length: TAG_LENGTH }, (_, i) => letter(i)).join('')
  const seconds = number(14, ride && Math.round(ride.seconds * 100)) / 100
  const returns = Array.from({ length: number(6, ride?.returns.length) }, (_, i) => number(10, ride?.returns[i]))
  return {
    tag, seconds, returns,
    along: line(squeeze, 'along', notesIn(seconds, ALONG), 1, ride?.along),
    across: line(squeeze, 'across', notesIn(seconds, ACROSS), 0.5, ride?.across),
  }
}

/** A bike mostly carries on the way it was going, so only the difference to that is worth a note. */
function line(squeeze: Squeeze, name: string, count: number, carryOn: number, wanted?: readonly number[]): number[] {
  const notes: number[] = []
  let [at, pace, last, older] = [0, 0, 0, 0]
  while (notes.length < count) {
    const expected = Math.round(pace * carryOn)
    const surprise = difference(squeeze, name, last, older, wanted && wanted[notes.length] - at - expected)
    pace = expected + surprise
    at += pace
    notes.push(at)
    ;[older, last] = [last, surprise]
  }
  return notes
}

/** A whole number that is often zero. How big the last two were tells what to expect. */
function difference(squeeze: Squeeze, name: string, last: number, older: number, wanted = 0): number {
  const busy = Math.min(3, Math.floor((Math.abs(last) * 2 + Math.abs(older) + 1) / 2))
  if (!squeeze.ask(`${name} differs ${busy}`, wanted !== 0)) return 0
  const minus = squeeze.ask(`${name} minus ${Math.sign(last)} ${Math.sign(older)}`, wanted < 0)
  const size = Math.abs(wanted)
  let bits = 1
  while (bits < JUMP_BITS && squeeze.ask(`${name} longer ${bits} ${busy > 1}`, size >> bits > 0)) bits += 1
  let value = 1
  for (let i = bits - 2; i >= 0; i -= 1) value = value * 2 + Number(squeeze.ask(`${name} bit ${bits} ${i}`, ((size >> i) & 1) === 1))
  return minus ? -value : value
}

/** A one goes in front, so that no zeros get lost. */
function toText(bytes: readonly number[]): string {
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return BigInt(`0x1${hex}`).toString(DIGITS).toUpperCase()
}

function toBytes(text: string): number[] {
  const number = [...text].reduce((sum, digit) => sum * BigInt(DIGITS) + BigInt(parseInt(digit, DIGITS)), 0n)
  return (number.toString(16).slice(1).match(/../g) ?? []).map((pair) => parseInt(pair, 16))
}

/** Three letters worked out from all the others. One wrong letter anywhere, and they no longer match. */
function seal(body: string): string {
  let sum = 0x811c9dc5
  for (const letter of ROAD + body) sum = Math.imul(sum ^ letter.charCodeAt(0), 0x01000193)
  return ((sum >>> 0) % DIGITS ** SEAL_LENGTH).toString(DIGITS).toUpperCase().padStart(SEAL_LENGTH, '0')
}
