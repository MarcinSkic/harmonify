import type { CategoryPoolTrack } from './categoryPool'
import type { CategoryDimension, CategoryPoolState } from './schemas'
import type { RandomSource } from './shuffle'
import { createCategoryPool, freezeDimensions, getCountsGiven, isCategoryPoolExhausted } from './categoryPool'

/**
 * What a category game starts from: its own copy of the contest's dimensions and the full pools.
 * Throws when no track sits in a category of every dimension.
 */
export function startCategoryGame(
  tracks: CategoryPoolTrack[],
  dimensions: CategoryDimension[],
  random: RandomSource,
): { dimensions: CategoryDimension[], categoryPoolState: CategoryPoolState } {
  const frozenDimensions = freezeDimensions(dimensions)
  const pool = createCategoryPool(
    tracks,
    frozenDimensions.flatMap(dimension => dimension.categories),
    random,
  )
  // The setup screen gates on the coverage report's `playable` computed from this very pool, but
  // this stays as a defense against a caller that skips that gate: an unplayable pool here must
  // not drop the host into a game that can never deal a round.
  if (isCategoryPoolExhausted(pool, frozenDimensions))
    throw new Error('No track in the selected sources matches a category in every dimension')

  return {
    dimensions: frozenDimensions,
    categoryPoolState: {
      ...pool,
      // The unnarrowed counts at start are the initial counts — for the categories the same numbers
      // `createCategoryPool` wrote, plus each optional dimension's Random tile, whose union of pools
      // cannot be derived from its categories' counts later (a track may sit in several of them).
      initialCounts: {
        ...pool.initialCounts,
        ...getCountsGiven(pool, frozenDimensions, {}),
      },
    },
  }
}
