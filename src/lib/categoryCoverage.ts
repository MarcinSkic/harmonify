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
  optional: boolean
  skipMultiplier: number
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

export interface CoverageReportDimension {
  id: string
  name: string
  optional: boolean
  skipMultiplier: number
  /**
   * Σ(count × multiplier) / Σ count over the dimension's categories, counting `playable` tracks only
   * — roughly the stake a pick would have brought on average, for the organizer to weigh
   * `skipMultiplier` against. A track matching several categories of the dimension counts in each,
   * as in `count`. `null` when no playable track matches the dimension.
   */
  averageMultiplier: number | null
}

export interface CoverageReport {
  total: number
  /** The set's `basePoints`, so a row can show what its category is worth on its own. */
  basePoints: number
  /** In the set's order; the rows of `perCategory` point back here through `dimensionId`. */
  dimensions: CoverageReportDimension[]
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
 * Optional dimensions do not change `playable`: a dimension left to chance still draws from its own
 * categories, so a track matching none of them is unplayable either way.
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
  // Per dimension, over playable tracks only: Σ multiplier and the number of matches summed.
  const playableMultiplierSum = new Map<string, number>()
  const playableMatches = new Map<string, number>()
  let playable = 0
  let matchedByNone = 0
  let matchedByMultiple = 0

  for (const track of tracks) {
    let matchedSeveralInOneDimension = false
    const matchedPerDimension = dimensions.map((dimension) => {
      const matched = dimension.categories.filter(category => matchesCategory(track.fields, category.match))
      for (const category of matched)
        counts.set(category.id, (counts.get(category.id) ?? 0) + 1)
      if (matched.length > 1)
        matchedSeveralInOneDimension = true
      return matched
    })

    const matchedEveryDimension = dimensions.length > 0 && matchedPerDimension.every(matched => matched.length > 0)
    if (matchedEveryDimension) {
      playable++
      dimensions.forEach((dimension, index) => {
        const matched = matchedPerDimension[index]
        playableMultiplierSum.set(
          dimension.id,
          (playableMultiplierSum.get(dimension.id) ?? 0) + matched.reduce((sum, category) => sum + category.multiplier, 0),
        )
        playableMatches.set(dimension.id, (playableMatches.get(dimension.id) ?? 0) + matched.length)
      })
    }
    if (matchedPerDimension.every(matched => matched.length === 0))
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
    dimensions: dimensions.map(({ id, name, optional, skipMultiplier }) => {
      const matches = playableMatches.get(id) ?? 0
      return {
        id,
        name,
        optional,
        skipMultiplier,
        averageMultiplier: matches > 0
          ? (playableMultiplierSum.get(id) ?? 0) / matches
          : null,
      }
    }),
    perCategory,
    playable,
    matchedByNone,
    matchedByMultiple,
  }
}
