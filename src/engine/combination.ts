import type { CategoryDimension } from './schemas'

/**
 * The value a round's choice holds for a dimension left to chance ("Random"). A category id is a
 * UUID, so it can never collide with this.
 */
export const SKIP = '*'

/**
 * A round's pick: per dimension id, the picked category id or `SKIP`. A dimension without an entry
 * has nothing picked yet — the picker's selection is a partial choice.
 *
 * `SKIP` in a mandatory dimension is refused by the store when it is selected; the engine does not
 * check it again.
 */
export type CombinationChoice = Record<string, string>

/** How a dimension left to chance shows up in a combination key and in the picker's counts. */
export function skipToken(dimensionId: string): string {
  return `${SKIP}${dimensionId}`
}

/**
 * Rebuilds the choice of a round stored as `categoryIds` + `skippedDimensionIds`: each picked
 * category goes back to the dimension that holds it. A dimension matched by neither stays empty.
 */
export function choiceFromCategoryIds(
  dimensions: CategoryDimension[],
  categoryIds: string[],
  skippedDimensionIds: string[] = [],
): CombinationChoice {
  const picked = new Set(categoryIds)
  const skipped = new Set(skippedDimensionIds)
  const choice: CombinationChoice = {}
  for (const dimension of dimensions) {
    if (skipped.has(dimension.id)) {
      choice[dimension.id] = SKIP
      continue
    }
    const category = dimension.categories.find(c => picked.has(c.id))
    if (category)
      choice[dimension.id] = category.id
  }
  return choice
}

/** Every dimension left to chance — a round played fully blind, which the limits do not apply to. */
export function isFullyBlind(dimensions: CategoryDimension[], choice: CombinationChoice): boolean {
  return dimensions.length > 0 && dimensions.every(dimension => choice[dimension.id] === SKIP)
}

function keyOfTokens(tokens: string[]): string {
  return [...tokens].sort().join('+')
}

/**
 * Identifies a combination regardless of the order its categories were picked in — what the
 * `no-streak` and `once` limits compare. Tokens are the picked category ids and, for a dimension
 * left to chance, `skipToken(dimensionId)`, so `80s+*` and `80s+Drama` are different keys. A
 * single category's key is its bare id. Games in progress store these keys, so the format must not
 * change.
 */
export function combinationKey(dimensions: CategoryDimension[], choice: CombinationChoice): string {
  const tokens: string[] = []
  for (const dimension of dimensions) {
    const value = choice[dimension.id]
    if (value !== undefined) {
      tokens.push(value === SKIP
        ? skipToken(dimension.id)
        : value)
    }
  }
  return keyOfTokens(tokens)
}

/** `combinationKey` of a stored round, which keeps its choice as `categoryIds` + `skippedDimensionIds`. */
export function roundCombinationKey(
  categoryIds: readonly string[],
  skippedDimensionIds: readonly string[] = [],
): string {
  return keyOfTokens([
    ...categoryIds,
    ...skippedDimensionIds.map(skipToken),
  ])
}

/**
 * What a round of this choice is worth: `basePoints × Π multiplier`, where a dimension left to
 * chance brings its `skipMultiplier` — a stake known when picking, whatever track comes up. Rounded
 * only once at the end so fractional multipliers do not compound rounding errors. A dimension
 * without a pick, or a category its dimension does not hold, is a caller bug — the choice comes off
 * the same frozen dimensions — so it throws rather than score ×1.
 */
export function combinationPoints(
  basePoints: number,
  dimensions: CategoryDimension[],
  choice: CombinationChoice,
): number {
  let points = basePoints
  for (const dimension of dimensions) {
    const value = choice[dimension.id]
    if (value === undefined)
      throw new Error(`Dimension "${dimension.name}" has no pick`)
    if (value === SKIP) {
      points *= dimension.skipMultiplier
      continue
    }
    const category = dimension.categories.find(c => c.id === value)
    if (!category)
      throw new Error(`Category "${value}" is not in dimension "${dimension.name}"`)
    points *= category.multiplier
  }
  return Math.round(points)
}
