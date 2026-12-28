import type { Contest, GameResult, LinkPreview, LinkPreviewStatus, LocalGame, OverlayField, TrackOverlay } from '@/db/schemas'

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

/** What the user annotated tracks with, by the overlay key of the track. */
export interface TrackOverlayRepository {
  get: (key: string) => Promise<TrackOverlay | undefined>
  /** The overlays found under the given keys; a key without one is left out. */
  getMany: (keys: string[]) => Promise<TrackOverlay[]>
  getAll: () => Promise<TrackOverlay[]>
  /**
   * Writes the overlay of one key. `plan` gets the stored one, or `undefined` when there is none, and
   * returns the whole overlay to save under the same key, or `undefined` to write nothing.
   *
   * Reading and saving are one unit: no other write gets in between, so changes to two fields made at
   * once both stay. When `plan` throws or the write fails, nothing is saved and the promise rejects.
   *
   * `plan` is synchronous and must not call the storage. It runs exactly once, unless the overlay could
   * not be read, and then it does not run at all.
   */
  change: (key: string, plan: (stored: TrackOverlay | undefined) => TrackOverlay | undefined) => Promise<void>
  /**
   * Moves overlays to new keys: saves every `row` under its own key, then deletes every `from`. All or
   * nothing.
   */
  move: (moves: Array<{ row: TrackOverlay, from: string }>) => Promise<void>
  /**
   * Visits every stored overlay, in no particular order, without holding all of them in memory. `visit`
   * is synchronous and must not call the storage.
   */
  each: (visit: (overlay: TrackOverlay) => void) => Promise<void>
}

/** The registry of overlay field names, by name. */
export interface OverlayFieldRepository {
  get: (name: string) => Promise<OverlayField | undefined>
  /** All fields by name, compared as plain strings, so capital letters come before small ones. */
  getAll: () => Promise<OverlayField[]>
  /** Adds the field, or replaces the stored one of the same name. */
  save: (field: OverlayField) => Promise<void>
  /** Deleting a field that is not there is not an error. */
  delete: (name: string) => Promise<void>
  /** Ordered like `getAll`. */
  observeAll: () => LiveQuery<OverlayField[]>
}

/**
 * The images fetched for preview URLs, and how far the fetching has got, by URL. The records carry the
 * images, so whatever only needs URLs has a method that does not load them.
 */
export interface LinkPreviewRepository {
  get: (url: string) => Promise<LinkPreview | undefined>
  /** Ordered by URL. */
  getByStatus: (status: LinkPreviewStatus) => Promise<LinkPreview[]>
  /** The URLs of all records, without loading the images. */
  getUrls: () => Promise<string[]>
  /** Adds the record, or replaces the stored one of the same URL whole. */
  save: (preview: LinkPreview) => Promise<void>
  /**
   * Changes only the given fields; one given as `undefined` is removed. A record deleted in the
   * meantime is not brought back, and that is not an error.
   */
  update: (url: string, patch: Partial<Omit<LinkPreview, 'url'>>) => Promise<void>
  /** URLs without a record are not an error. */
  delete: (urls: string[]) => Promise<void>
  observe: (url: string) => LiveQuery<LinkPreview | undefined>
  /**
   * The URLs whose fetch has ended, by how it ended, without loading the images. Both lists come from
   * one consistent read, so no URL is in both.
   */
  observeUrlsByStatus: () => LiveQuery<Record<'fetched' | 'error', string[]>>
}
