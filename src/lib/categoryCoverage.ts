import type { CategoryMatch, FieldBag } from './categoryPredicate'
import { matchesCategory } from './categoryPredicate'

export interface CoverageCategory {
  id: string
  displayName: string
  match: CategoryMatch
  multiplier: number
}

export interface CoverageDimension {
  id: string
  name: string
  categories: CoverageCategory[]
}

export interface CoverageTrack {
  id: string
  fields: FieldBag
}

export interface CategoryCoverage {
  categoryId: string
  dimensionId: string
  displayName: string
  /** Carried through from the input so a report row renders without joining back to the category. */
  multiplier: number
  count: number
  /** count < plannedRounds — warns that the category cannot fill the planned number of rounds */
  tooFewForRounds: boolean
}

export interface CoverageReport {
  total: number
  /** The set's `basePoints`, so a row can show what its category is worth on its own. */
  basePoints: number
  /** In the set's order; the rows of `perCategory` point back here through `dimensionId`. */
  dimensions: Array<{ id: string, name: string }>
  perCategory: CategoryCoverage[]
  /** Tracks matching at least one category in every dimension — the only ones a round can deal. */
  playable: number
  matchedByNone: number
  /** Tracks matching more than one category of the same dimension. */
  matchedByMultiple: number
}

/**
 * Counts how the materialized pool spreads over the categories of a set, so the host sees before the
 * game how many tracks land where.
 *
 * The numbers are **after `valueLimitations`**: the caller (`LocalSetupView`) runs
 * `applyValuesLimitations` on the pool before it ever reaches this function, so a category's count
 * reflects what a game can actually deal, not the raw, untrimmed library (main plan §4.2).
 *
 * `matchedByMultiple` counts overlap within a dimension only: across dimensions every playable track
 * matches several categories by design, so a set-wide count would say nothing. With one dimension
 * both readings coincide.
 *
 * `plannedRounds === null` means unlimited rounds, so nothing can be "too few".
 */
export function buildCoverageReport(
  tracks: CoverageTrack[],
  dimensions: CoverageDimension[],
  basePoints: number,
  plannedRounds: number | null,
): CoverageReport {
  const counts = new Map<string, number>()
  let playable = 0
  let matchedByNone = 0
  let matchedByMultiple = 0

  for (const track of tracks) {
    let matchedAny = false
    let matchedEveryDimension = dimensions.length > 0
    let matchedSeveralInOneDimension = false

    for (const dimension of dimensions) {
      let matchesInDimension = 0
      for (const category of dimension.categories) {
        if (!matchesCategory(track.fields, category.match))
          continue
        matchesInDimension++
        counts.set(category.id, (counts.get(category.id) ?? 0) + 1)
      }

      if (matchesInDimension === 0)
        matchedEveryDimension = false
      else
        matchedAny = true
      if (matchesInDimension > 1)
        matchedSeveralInOneDimension = true
    }

    if (matchedEveryDimension)
      playable++
    if (!matchedAny)
      matchedByNone++
    if (matchedSeveralInOneDimension)
      matchedByMultiple++
  }

  const perCategory = dimensions.flatMap(dimension =>
    dimension.categories.map<CategoryCoverage>((category) => {
      const count = counts.get(category.id) ?? 0
      return {
        categoryId: category.id,
        dimensionId: dimension.id,
        displayName: category.displayName,
        multiplier: category.multiplier,
        count,
        tooFewForRounds: plannedRounds !== null && count < plannedRounds,
      }
    }),
  )

  return {
    total: tracks.length,
    basePoints,
    dimensions: dimensions.map(({ id, name }) => ({ id, name })),
    perCategory,
    playable,
    matchedByNone,
    matchedByMultiple,
  }
}
