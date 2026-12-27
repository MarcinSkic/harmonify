import type { Category, CategoryDimension, CategoryPoolState } from '../schemas'
import type { RandomSource } from '../shuffle'

/** A source of chance that leaves a shuffled list in the order it came in, for a hand-written order. */
export const keepOrder: RandomSource = () => 1 - Number.EPSILON

export function genreIs(genre: string): Category['match'] {
  return {
    all: [
      {
        is: { genre },
      },
    ],
  }
}

export function makeCategory(id: string, match: Category['match']): Category {
  return {
    id,
    match,
    displayName: id,
    multiplier: 1,
  }
}

/** Every category in one dimension, at ×1. */
export function oneDimension(categories: Category[]): CategoryDimension[] {
  return [
    {
      id: 'dim',
      name: 'Categories',
      optional: false,
      skipMultiplier: 1,
      categories,
    },
  ]
}

export function dimension(id: string, multipliers: Record<string, number>): CategoryDimension {
  return {
    id,
    name: id,
    optional: false,
    skipMultiplier: 1,
    categories: Object.entries(multipliers).map(([categoryId, multiplier]) => ({
      ...makeCategory(categoryId, genreIs(categoryId)),
      multiplier,
    })),
  }
}

/** A pool state with a hand-written order and history, so a test can say *which* track must win. */
export function stateWithPools(
  categoryPools: Record<string, string[]>,
  playedTrackIds: string[] = [],
): CategoryPoolState {
  const initialCounts = Object.fromEntries(
    Object.entries(categoryPools).map(([id, ids]) => [id, ids.length]),
  )
  return { categoryPools, playedTrackIds, initialCounts }
}
