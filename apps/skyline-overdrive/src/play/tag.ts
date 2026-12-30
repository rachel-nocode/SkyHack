/** The three letters a rider signs with, the way arcades have always done it. */

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const TAG_LENGTH = 3

/** Three-letter words that should not end up on a big screen in public. */
const BLOCKED = new Set(['ASS', 'CUM', 'FAG', 'FUC', 'FUK', 'JIZ', 'KKK', 'KYS', 'NIG', 'SEX', 'TIT', 'WTF'])

export const isTag = (text: string): boolean =>
  text.length === TAG_LENGTH && [...text].every((letter) => LETTERS.includes(letter)) && !BLOCKED.has(text)
