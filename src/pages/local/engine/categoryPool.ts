import type { Category, CategoryPoolState, FieldMinDistance, FrozenDimension } from '@/db/schemas'
import type { FieldBag } from '@/lib/categoryPredicate'
import type { MinDistanceChoice } from '@/lib/minDistance'
import { matchesCategory } from '@/lib/categoryPredicate'
import { selectByMinDistance } from '@/lib/minDistance'
import { shuffle } from '@/lib/shuffle'

/** Since Phase 2 a pool is built from predicate categories and nothing else. */
export type EngineCategory = Category

export type { FrozenDimension }

/** A set's dimension with its categories resolved — what a game is started from. */
export interface DimensionWithCategories {
  id: string
  name: string
  categories: EngineCategory[]
}

/** Keeps what the running game needs off each category: its id, and its multiplier at start time. */
export function freezeDimensions(dimensions: DimensionWithCategories[]): FrozenDimension[] {
  return dimensions.map(dimension => ({
    id: dimension.id,
    name: dimension.name,
    categories: dimension.categories.map(category => ({ id: category.id, multiplier: category.multiplier })),
  }))
}

/**
 * All the pool needs off a track: an id to play and the metadata bag its predicate is tested
 * against. `PlaylistBasedCategory` no longer builds pools — it read `playlistIds`, which this shape
 * does not carry — and survives only so games frozen in Phase 1 still show their category names.
 */
export interface CategoryPoolTrack {
  id: string
  fields: FieldBag
}

export function createCategoryPool(
  tracks: CategoryPoolTrack[],
  categories: EngineCategory[],
): CategoryPoolState {
  const categoryPools: Record<string, string[]> = {}
  for (const category of categories) {
    const matchingIds = tracks
      .filter(track => matchesCategory(track.fields, category.match))
      .map(track => track.id)
    categoryPools[category.id] = shuffle(matchingIds)
  }

  const initialCounts: Record<string, number> = {}
  for (const [id, ids] of Object.entries(categoryPools))
    initialCounts[id] = ids.length

  return { categoryPools, playedTrackIds: [], initialCounts }
}

/**
 * What the spacing rules of the running game need on top of the pool state. Both halves default to
 * empty, and an empty rule list is the identity in `selectByMinDistance`, so a caller that knows
 * nothing about distances — or a game frozen before they existed — keeps playing exactly as before.
 */
export interface CategoryPickContext {
  /**
   * Field bag per track id, for the candidates and for the already played tracks alike. An id
   * missing from here yields an empty bag, which no rule constrains: that is how a game sourced
   * from the local library, which carries no `fields` at all, plays as if the rules were absent.
   */
  fieldsById: Record<string, FieldBag>
  minDistances: FieldMinDistance[]
}

const NO_SPACING: CategoryPickContext = { fieldsById: {}, minDistances: [] }

/**
 * The tracks a combination of categories (one per dimension) can still deal: the intersection of
 * their pools. The order is taken from the first pool, which `createCategoryPool` already shuffled,
 * so the result stays in random order and needs no reshuffle (decision F4.4). No ids, or an id
 * without a pool, yields no candidates.
 */
export function combinationCandidates(
  state: CategoryPoolState,
  categoryIds: string[],
): string[] {
  // A record lookup is typed as always present, but an id the pool never saw yields `undefined`.
  const pools: Array<string[] | undefined> = categoryIds.map(id => state.categoryPools[id])
  const [first, ...rest] = pools
  if (!first || rest.includes(undefined))
    return []
  const others = rest.map(pool => new Set(pool))
  return first.filter(id => others.every(pool => pool.has(id)))
}

/**
 * The chip counters of the picker: for every category, how many tracks it would deal combined with
 * what is already selected in the **other** dimensions. The selection in a category's own dimension
 * is ignored — picking that category replaces it — and so is a dimension with nothing selected yet.
 * Keyed by category id alone, since a category sits in at most one dimension of a set.
 */
export function getCountsGiven(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
  selection: Record<string, string>,
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const dimension of dimensions) {
    const otherSelected = dimensions
      .filter(other => other.id !== dimension.id)
      .map(other => selection[other.id])
      .filter((id): id is string => id !== undefined)
    for (const category of dimension.categories)
      counts[category.id] = combinationCandidates(state, [category.id, ...otherSelected]).length
  }
  return counts
}

export function pickFromCategories(
  state: CategoryPoolState,
  categoryIds: string[],
  context: CategoryPickContext = NO_SPACING,
): {
  trackId: string
  newState: CategoryPoolState
  /** Why this track won — diagnostics only; nothing is persisted or rendered from it yet. */
  selection: MinDistanceChoice<CategoryPoolTrack>
} {
  // The candidates keep the shuffled order of the first pool and are not reshuffled here (decision
  // F4.4): the engine takes the first candidate the rules allow, so "first in an already random
  // order" is what keeps the pick uniform among the tracks that are playable this round.
  const candidates: CategoryPoolTrack[] = combinationCandidates(state, categoryIds)
    .map(id => ({ id, fields: context.fieldsById[id] ?? {} }))
  const history = state.playedTrackIds.map(id => context.fieldsById[id] ?? {})

  // No candidate at all means an empty combination or an unknown category — reported by the engine.
  const selection = selectByMinDistance(candidates, history, context.minDistances)
  if (!selection)
    throw new Error(`Combination "${combinationKey(categoryIds)}" is exhausted`)

  const trackId = selection.track.id

  // Remove trackId from EVERY category's pool — the played track disappears from all categories.
  // Keep empty categories in the map so the UI can display them as disabled.
  const newCategoryPools: Record<string, string[]> = {}
  for (const [id, ids] of Object.entries(state.categoryPools))
    newCategoryPools[id] = ids.filter(currentId => currentId !== trackId)

  return {
    trackId,
    newState: {
      categoryPools: newCategoryPools,
      playedTrackIds: [...state.playedTrackIds, trackId],
      initialCounts: state.initialCounts,
    },
    selection,
  }
}

/**
 * A round needs one category from every dimension, so the game is over once no track sits in at
 * least one pool of each dimension — even while some pools still hold tracks. A dimension without
 * categories can never be satisfied, and no dimensions at all leave nothing to pick from.
 */
export function isCategoryPoolExhausted(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
): boolean {
  const perDimension = dimensions.map(dimension =>
    new Set(dimension.categories.flatMap(category => state.categoryPools[category.id] ?? [])),
  )
  const [first, ...rest] = perDimension
  if (!first)
    return true
  for (const id of first) {
    if (rest.every(ids => ids.has(id)))
      return false
  }
  return true
}

/**
 * Every combination (one category per dimension, in dimension order) that can still deal a track.
 * Walks the dimensions narrowing the candidate set as it goes, so a branch with no common track is
 * dropped before the dimensions after it multiply it out.
 */
export function playableCombinations(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
): string[][] {
  const combinations: string[][] = []

  function walk(index: number, categoryIds: string[], candidates: Set<string> | null) {
    const dimension = dimensions.at(index)
    if (!dimension) {
      combinations.push(categoryIds)
      return
    }
    for (const category of dimension.categories) {
      const pool = state.categoryPools[category.id] ?? []
      const narrowed = new Set(candidates
        ? pool.filter(id => candidates.has(id))
        : pool)
      if (narrowed.size > 0)
        walk(index + 1, [...categoryIds, category.id], narrowed)
    }
  }

  if (dimensions.length > 0)
    walk(0, [], null)
  return combinations
}

/**
 * Identifies a combination regardless of the order its categories were picked in — what the
 * `no-streak` and `once` limits compare. A single category's key is its bare id.
 */
export function combinationKey(categoryIds: string[]): string {
  return [...categoryIds].sort().join('+')
}

/**
 * What a round of this combination is worth: `basePoints × Π multiplier`, rounded only once at the
 * end so fractional multipliers do not compound rounding errors. An id none of the dimensions holds
 * is a caller bug — the ids come off the same frozen dimensions — so it throws rather than score ×1.
 */
export function combinationPoints(
  basePoints: number,
  dimensions: FrozenDimension[],
  categoryIds: string[],
): number {
  const multipliers = new Map<string, number>()
  for (const dimension of dimensions) {
    for (const category of dimension.categories)
      multipliers.set(category.id, category.multiplier)
  }

  let points = basePoints
  for (const id of categoryIds) {
    const multiplier = multipliers.get(id)
    if (multiplier === undefined)
      throw new Error(`Category "${id}" is in none of the game's dimensions`)
    points *= multiplier
  }
  return Math.round(points)
}
