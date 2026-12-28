import type { LocalGame } from '@/db/schemas'
import type { CategoryDimension, CombinationChoice } from '@/engine'
import { choiceFromCategoryIds, combinationPoints, matchesCategory, SKIP } from '@/engine'

/** "80s · ? · Unpopular" — in dimension order, a dimension left to chance shown as `?`. */
function combinationName(dimensions: CategoryDimension[], choice: CombinationChoice): string {
  return dimensions
    .flatMap((dimension) => {
      const value = choice[dimension.id]
      if (value === SKIP)
        return ['?']
      return dimension.categories.filter(c => c.id === value).map(c => c.displayName)
    })
    .join(' · ')
}

/**
 * The name and the worth of the combination the current round is played for; `undefined` when it has
 * none: before the pick, for a forced track and in a random game.
 */
export function describeRoundCombination(game: LocalGame): { displayName: string, points?: number } | undefined {
  const ids = game.currentCategoryIds ?? []
  const skipped = game.currentSkippedDimensionIds
  if (ids.length === 0 && skipped.length === 0)
    return undefined
  const dimensions = game.dimensions ?? []
  const choice = choiceFromCategoryIds(dimensions, ids, skipped)
  return {
    displayName: combinationName(dimensions, choice),
    points: game.basePoints === undefined
      ? undefined
      : combinationPoints(game.basePoints, dimensions, choice),
  }
}

/** The categories the track also belongs to, besides those picked for the round. */
export function findOtherMatchingCategories(game: LocalGame, trackId: string): Array<{ displayName: string }> {
  if (!game.categoryPoolState)
    return []

  const currentIds = new Set(game.currentCategoryIds ?? [])
  const fields = game.navidromeTracks[trackId]?.fields ?? {}

  return (game.dimensions ?? [])
    .flatMap(dimension => dimension.categories)
    .filter(category => !currentIds.has(category.id) && matchesCategory(fields, category.match))
    .map(({ displayName }) => ({ displayName }))
}
