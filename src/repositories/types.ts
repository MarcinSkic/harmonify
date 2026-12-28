import type { Contest, GameResult, LocalGame } from '@/db/schemas'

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
   * one carries its whole track pool. `visit` is synchronous and must not call the storage.
   */
  each: (visit: (game: LocalGame) => void) => Promise<void>
}

/** The results of finished games, kept for the history, by the id of the game. */
export interface GameResultRepository {
  /** All results, the most recently finished first. */
  getAll: () => Promise<GameResult[]>
  get: (id: string) => Promise<GameResult | undefined>
  /** Adds the result, or replaces the stored one of the same id whole. Takes plain data. */
  save: (result: GameResult) => Promise<void>
  /** Saves each result as `save` does, all or nothing: when one cannot be stored, none is. */
  saveAll: (results: GameResult[]) => Promise<void>
  /** Deleting a result that is not there is not an error. */
  delete: (id: string) => Promise<void>
  /**
   * Visits every stored result, in no particular order, without holding all of them in memory.
   * `visit` is synchronous and must not call the storage.
   */
  each: (visit: (result: GameResult) => void) => Promise<void>
}

/** The contests, each stored whole with its dimensions, categories and rules. */
export interface ContestRepository {
  get: (id: string) => Promise<Contest | undefined>
  /** All contests by name, compared as plain strings, so capital letters come before small ones. */
  getAll: () => Promise<Contest[]>
  /**
   * The only way to add or change contests. `plan` gets all stored ones, in no particular order, and returns
   * those to save: each is added, or replaces the stored one of its id whole, in the order returned.
   * The ones it leaves out stay as they are.
   *
   * Reading and saving are one unit: no other write gets in between, so a plan can check a name or
   * build on the stored contest. When `plan` throws or a write fails, nothing is saved and the promise
   * rejects with that error.
   *
   * `plan` is synchronous and must not call the storage. It runs exactly once, unless the contests could
   * not be read, and then it does not run at all; so it may hand out ids and count.
   */
  change: (plan: (stored: Contest[]) => Contest[]) => Promise<void>
  /** Deleting a contest that is not there is not an error. */
  delete: (id: string) => Promise<void>
  observe: (id: string) => LiveQuery<Contest | undefined>
  /** Ordered like `getAll`. */
  observeAll: () => LiveQuery<Contest[]>
}
