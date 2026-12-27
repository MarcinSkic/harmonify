import type { RandomSource } from '../shuffle'

/**
 * A repeatable source of chance (mulberry32): the same seed always gives the same numbers. The
 * expected orders in the specs were computed with it, so changing it changes them.
 */
export function seededRandom(seed: number): RandomSource {
  let state = seed
  return () => {
    state = (state + 0x6D2B79F5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}
