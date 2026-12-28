import type { LocalGame } from '@/db/schemas'

/**
 * A read that stays up to date: calls `next` with the first result, and again after every change that
 * affects it. Returns the function that stops it, after which `next` is never called.
 *
 * A failed read is not reported: whoever listens keeps the last value it got.
 */
export type LiveQuery<T> = (next: (value: T) => void) => () => void

/** The single-device games, unfinished and finished alike, by their id. */
export interface GameRepository {
  get: (id: string) => Promise<LocalGame | undefined>
  /**
   * Adds the game, or replaces the stored one of the same id whole. Takes plain data: a caller
   * holding the game in reactive state hands over a copy without the proxies.
   */
  save: (game: LocalGame) => Promise<void>
  /** Deleting a game that is not there is not an error. */
  delete: (id: string) => Promise<void>
  /** Games still being played, the most recently created first. */
  getUnfinished: () => Promise<LocalGame[]>
  /**
   * Visits every stored game, in no particular order, without holding all of them in memory: each
   * one carries its whole track pool.
   */
  each: (visit: (game: LocalGame) => void) => Promise<void>
}
