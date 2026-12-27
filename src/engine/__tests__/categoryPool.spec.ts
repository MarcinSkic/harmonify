import type { CategoryPoolTrack } from '../categoryPool'
import type { FieldBag } from '../categoryPredicate'
import type { Category, CategoryDimension, CategoryPoolState } from '../schemas'
import { describe, expect, it } from 'vitest'
import {
  choiceFromCategoryIds,
  combinationCandidates,
  combinationKey,
  combinationPoints,
  createCategoryPool,
  freezeDimensions,
  getCountsGiven,
  hasCandidates,
  isCategoryPoolExhausted,
  isFullyBlind,
  markTrackPlayed,
  pickFromCategories,
  playableCombinations,
  roundCombinationKey,
  SKIP,
  skipToken,
} from '../categoryPool'
import { seededRandom } from './seededRandom'

function makeTrack(id: string, genres: string[]): CategoryPoolTrack {
  return {
    id,
    fields: genres.length > 0
      ? { genre: genres }
      : {},
  }
}

function genreIs(genre: string): Category['match'] {
  return {
    all: [
      {
        is: { genre },
      },
    ],
  }
}

function makeCategory(id: string, match: Category['match']): Category {
  return {
    id,
    match,
    displayName: id,
    multiplier: 1,
  }
}

/** Every category in one dimension, at ×1. */
function oneDimension(categories: Category[]): CategoryDimension[] {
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

function dimension(id: string, multipliers: Record<string, number>): CategoryDimension {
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

/** The bags a running game hands over, keyed by track id — one `work` value per track. */
function worksById(works: Record<string, string>): Record<string, FieldBag> {
  return Object.fromEntries(Object.entries(works).map(([id, work]) => [
    id,
    {
      work: [work],
    },
  ]))
}

/**
 * A pool state with a hand-written order and history, so a test can say *which* candidate must win.
 * `createCategoryPool` shuffles, which is exactly what these tests must not depend on.
 */
function stateWithPools(
  categoryPools: Record<string, string[]>,
  playedTrackIds: string[] = [],
): CategoryPoolState {
  const initialCounts = Object.fromEntries(
    Object.entries(categoryPools).map(([id, ids]) => [id, ids.length]),
  )
  return { categoryPools, playedTrackIds, initialCounts }
}

describe('categoryPool', () => {
  const tracks: CategoryPoolTrack[] = [
    makeTrack('t1', ['rock']),
    makeTrack('t2', ['rock', 'pop']),
    makeTrack('t3', ['pop']),
    makeTrack('t4', ['jazz']),
    makeTrack('t5', []), // no fields at all, matched by no positive predicate
  ]

  const rockCategory = makeCategory('cat-rock', genreIs('rock'))
  const popCategory = makeCategory('cat-pop', genreIs('pop'))
  const jazzCategory = makeCategory('cat-jazz', genreIs('jazz'))
  const categories = [rockCategory, popCategory, jazzCategory]

  describe('createCategoryPool', () => {
    it('groups tracks by category using the predicate', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))

      expect(pool.categoryPools[rockCategory.id]).toEqual(
        expect.arrayContaining(['t1', 't2']),
      )
      expect(pool.categoryPools[rockCategory.id]).toHaveLength(2)
      expect(pool.categoryPools[popCategory.id]).toEqual(
        expect.arrayContaining(['t2', 't3']),
      )
      expect(pool.categoryPools[popCategory.id]).toHaveLength(2)
      expect(pool.categoryPools[jazzCategory.id]).toEqual(['t4'])
      expect(pool.playedTrackIds).toHaveLength(0)
    })

    it('orders every pool the same way for the same seed, drawing category after category', () => {
      const pool = createCategoryPool([
        makeTrack('t1', ['rock']),
        makeTrack('t2', ['rock']),
        makeTrack('t3', ['rock', 'pop']),
        makeTrack('t4', ['rock', 'pop']),
        makeTrack('t5', ['pop']),
        makeTrack('t6', ['pop']),
      ], [rockCategory, popCategory], seededRandom(1))

      expect(pool).toEqual({
        categoryPools: {
          [rockCategory.id]: ['t4', 't2', 't1', 't3'],
          [popCategory.id]: ['t4', 't3', 't5', 't6'],
        },
        playedTrackIds: [],
        initialCounts: { [rockCategory.id]: 4, [popCategory.id]: 4 },
      })
    })

    it('supports categories that union several values with any', () => {
      const ostCategory = makeCategory('cat-ost', {
        any: [
          {
            is: { genre: 'rock' },
          },
          {
            is: { genre: 'jazz' },
          },
        ],
      })
      const pool = createCategoryPool(tracks, [ostCategory], seededRandom(1))

      expect(pool.categoryPools[ostCategory.id]).toEqual(
        expect.arrayContaining(['t1', 't2', 't4']),
      )
      expect(pool.categoryPools[ostCategory.id]).toHaveLength(3)
    })

    it('leaves a track matched by no predicate out of every pool', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))
      const allIds = Object.values(pool.categoryPools).flat()

      expect(allIds).not.toContain('t5')
    })

    it('pools the tracks a predicate matches on an absent field', () => {
      const untaggedCategory = makeCategory('cat-untagged', {
        all: [
          {
            isMissing: { genre: true },
          },
        ],
      })
      const pool = createCategoryPool(tracks, [untaggedCategory], seededRandom(1))

      expect(pool.categoryPools[untaggedCategory.id]).toEqual(['t5'])
    })

    it('matches field values regardless of case', () => {
      const pool = createCategoryPool(
        [
          makeTrack('loud', ['ROCK']),
        ],
        [rockCategory],
        seededRandom(1),
      )

      expect(pool.categoryPools[rockCategory.id]).toEqual(['loud'])
    })

    it('creates empty pool for category with no matching tracks', () => {
      const orphanCategory = makeCategory('cat-orphan', genreIs('metal'))
      const pool = createCategoryPool(tracks, [orphanCategory], seededRandom(1))

      expect(pool.categoryPools[orphanCategory.id]).toEqual([])
    })

    it('handles empty tracks array', () => {
      const pool = createCategoryPool([], categories, seededRandom(1))

      expect(pool.categoryPools[rockCategory.id]).toEqual([])
      expect(pool.categoryPools[popCategory.id]).toEqual([])
      expect(pool.categoryPools[jazzCategory.id]).toEqual([])
      expect(pool.playedTrackIds).toHaveLength(0)
    })

    it('handles empty categories array', () => {
      const pool = createCategoryPool(tracks, [], seededRandom(1))

      expect(pool.categoryPools).toEqual({})
      expect(pool.playedTrackIds).toHaveLength(0)
    })
  })

  describe('pickFromCategories (single dimension)', () => {
    it('picks a track from the given category', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))
      // The pick now runs through `selectByMinDistance`; called without a context it runs with no
      // rules, which is the identity, so the outcome is the one the head-of-the-pool pick gave.
      const { trackId, newState, selection } = pickFromCategories(pool, oneDimension(categories), { dim: jazzCategory.id }, seededRandom(1))

      expect(trackId).toBe('t4')
      expect(newState.playedTrackIds).toEqual(['t4'])
      expect(newState.categoryPools[jazzCategory.id]).toHaveLength(0)
      expect(selection.score).toBe(Number.POSITIVE_INFINITY)
      expect(selection.fallback).toBe(false)
      expect(selection.eligibleCount).toBe(1)
    })

    it('picks the first track in pool order when the game carries no rules', () => {
      // Two tracks of the same work and no rules: the pool order alone decides, exactly as before.
      const state = stateWithPools({
        [rockCategory.id]: ['t2', 't1'],
      })

      const { trackId } = pickFromCategories(state, oneDimension(categories), { dim: rockCategory.id }, seededRandom(1), {
        fieldsById: worksById({ t1: 'Madoka', t2: 'Madoka' }),
        minDistances: [],
      })

      expect(trackId).toBe('t2')
    })

    it('skips a track whose work was played two rounds ago under distance 3', () => {
      // Played so far: Nanoha, then Madoka. A Madoka candidate would land at gap 1 and a Nanoha one
      // at gap 2 — both short of 3 — so the first candidate carrying an unplayed work wins.
      const state = stateWithPools({
        [rockCategory.id]: ['madoka', 'nanoha', 'fate'],
      }, ['p1', 'p2'])

      const { trackId, selection } = pickFromCategories(state, oneDimension(categories), { dim: rockCategory.id }, seededRandom(1), {
        fieldsById: worksById({
          p1: 'Nanoha',
          p2: 'Madoka',
          madoka: 'Madoka',
          nanoha: 'Nanoha',
          fate: 'Fate',
        }),
        minDistances: [
          { name: 'work', distance: 3 },
        ],
      })

      expect(trackId).toBe('fate')
      expect(selection.fallback).toBe(false)
      expect(selection.eligibleCount).toBe(1)
    })

    it('reads the history from playedTrackIds in play order, force-played tracks included', () => {
      // A track the host forces lands in `playedTrackIds` without coming through here,
      // so a forced track occupies a round of the history like any other — and where it sits in that
      // history is what decides, which is why the same two rounds swapped give the other answer.
      const fieldsById = worksById({
        forced: 'Madoka',
        older: 'Nanoha',
        m: 'Madoka',
        n: 'Nanoha',
      })
      const minDistances = [
        { name: 'work', distance: 2 },
      ]

      const forcedLast = pickFromCategories(
        stateWithPools({
          [rockCategory.id]: ['m', 'n'],
        }, ['older', 'forced']),
        oneDimension(categories),
        { dim: rockCategory.id },
        seededRandom(1),
        { fieldsById, minDistances },
      )
      const forcedFirst = pickFromCategories(
        stateWithPools({
          [rockCategory.id]: ['m', 'n'],
        }, ['forced', 'older']),
        oneDimension(categories),
        { dim: rockCategory.id },
        seededRandom(1),
        { fieldsById, minDistances },
      )

      expect(forcedLast.trackId).toBe('n')
      expect(forcedFirst.trackId).toBe('m')
    })

    it('never blocks a track the game knows no fields for', () => {
      // Every candidate gets an empty bag, so no rule reaches it and the first in the pool plays.
      const state = stateWithPools({
        [rockCategory.id]: ['t1', 't2'],
      }, ['p1'])

      const { trackId, selection } = pickFromCategories(state, oneDimension(categories), { dim: rockCategory.id }, seededRandom(1), {
        fieldsById: worksById({ p1: 'Madoka' }),
        minDistances: [
          { name: 'work', distance: 10 },
        ],
      })

      expect(trackId).toBe('t1')
      expect(selection.score).toBe(Number.POSITIVE_INFINITY)
      expect(selection.fallback).toBe(false)
    })

    it('takes the least offending track and flags a fallback when every candidate is blocked', () => {
      // Madoka ran 3 rounds back and Nanoha 1: `distance: 5` blocks both, and Madoka is the one
      // closer to being allowed — so the winner is not the first candidate in pool order.
      const state = stateWithPools({
        [rockCategory.id]: ['nanoha', 'madoka'],
      }, ['p1', 'p2', 'p3'])

      const { trackId, selection } = pickFromCategories(state, oneDimension(categories), { dim: rockCategory.id }, seededRandom(1), {
        fieldsById: worksById({
          p1: 'Madoka',
          p2: 'Fate',
          p3: 'Nanoha',
          madoka: 'Madoka',
          nanoha: 'Nanoha',
        }),
        minDistances: [
          { name: 'work', distance: 5 },
        ],
      })

      expect(trackId).toBe('madoka')
      expect(selection.fallback).toBe(true)
      expect(selection.eligibleCount).toBe(0)
      expect(selection.score).toBe(-2)
      expect(selection.limiting).toEqual([
        {
          field: 'work',
          value: 'madoka',
          gap: 3,
          required: 5,
        },
      ])
    })

    it('removes the picked track from ALL categories it belonged to', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))
      // t2 carries genre [rock, pop], so it sits in both rockCategory and popCategory.
      // Force-pick by deterministic ordering.
      const forcedState = {
        ...pool,
        categoryPools: {
          ...pool.categoryPools,
          [rockCategory.id]: ['t2', 't1'],
          [popCategory.id]: ['t2', 't3'],
        },
      }
      const { trackId, newState } = pickFromCategories(forcedState, oneDimension(categories), { dim: rockCategory.id }, seededRandom(1))

      expect(trackId).toBe('t2')
      expect(newState.categoryPools[rockCategory.id]).toEqual(['t1'])
      expect(newState.categoryPools[popCategory.id]).toEqual(['t3'])
    })

    it('keeps empty categories in the map (for UI display)', () => {
      const soloCategory = makeCategory('cat-solo', genreIs('solo'))
      const pool = createCategoryPool(
        [
          makeTrack('only', ['solo']),
        ],
        [soloCategory],
        seededRandom(1),
      )
      const { newState } = pickFromCategories(pool, oneDimension([soloCategory]), { dim: soloCategory.id }, seededRandom(1))

      expect(newState.categoryPools[soloCategory.id]).toEqual([])
      expect(soloCategory.id in newState.categoryPools).toBe(true)
    })

    it('does not mutate the original state', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))
      const originalJazz = [...pool.categoryPools[jazzCategory.id]]

      pickFromCategories(pool, oneDimension(categories), { dim: jazzCategory.id }, seededRandom(1))

      expect(pool.categoryPools[jazzCategory.id]).toEqual(originalJazz)
      expect(pool.playedTrackIds).toHaveLength(0)
    })

    it('throws when the category is empty', () => {
      const soloCategory = makeCategory('cat-solo', genreIs('solo'))
      const pool = createCategoryPool(
        [
          makeTrack('only', ['solo']),
        ],
        [soloCategory],
        seededRandom(1),
      )
      const drained = pickFromCategories(pool, oneDimension([soloCategory]), { dim: soloCategory.id }, seededRandom(1)).newState

      expect(() => pickFromCategories(drained, oneDimension([soloCategory]), { dim: soloCategory.id }, seededRandom(1))).toThrow('exhausted')
    })

    it('throws when the category does not exist', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))

      expect(() => pickFromCategories(pool, oneDimension(categories), { dim: 'nonexistent' }, seededRandom(1))).toThrow('exhausted')
    })
  })

  describe('markTrackPlayed', () => {
    function twoCategoryState(): CategoryPoolState {
      return stateWithPools({
        [rockCategory.id]: ['t1', 't2'],
        [popCategory.id]: ['t2', 't3'],
        [jazzCategory.id]: ['t2'],
      }, ['p1'])
    }

    it('takes the track out of every pool and puts it last in the history', () => {
      expect(markTrackPlayed(twoCategoryState(), 't2')).toEqual({
        categoryPools: {
          [rockCategory.id]: ['t1'],
          [popCategory.id]: ['t3'],
          // Emptied, but still there for the UI.
          [jazzCategory.id]: [],
        },
        playedTrackIds: ['p1', 't2'],
        initialCounts: { [rockCategory.id]: 2, [popCategory.id]: 2, [jazzCategory.id]: 1 },
      })
    })

    it('puts a track forced again in the history once more', () => {
      const once = markTrackPlayed(twoCategoryState(), 't2')
      const twice = markTrackPlayed(once, 't2')

      expect(twice.playedTrackIds).toEqual(['p1', 't2', 't2'])
      expect(twice.categoryPools).toEqual(once.categoryPools)
    })

    it('counts a track that sits in no pool as played, leaving the pools as they were', () => {
      const state = twoCategoryState()
      const played = markTrackPlayed(state, 'unmatched')

      expect(played.categoryPools).toEqual(state.categoryPools)
      expect(played.playedTrackIds).toEqual(['p1', 'unmatched'])
    })

    it('does not mutate the original state', () => {
      const state = twoCategoryState()
      markTrackPlayed(state, 't2')

      expect(state).toEqual(twoCategoryState())
    })

    it('makes a later pick keep its distance from the forced track', () => {
      const state = stateWithPools({
        [rockCategory.id]: ['madoka1', 'madoka2', 'nanoha'],
      })
      function pickAfter(before: CategoryPoolState) {
        return pickFromCategories(before, oneDimension(categories), { dim: rockCategory.id }, seededRandom(1), {
          fieldsById: worksById({ madoka1: 'Madoka', madoka2: 'Madoka', nanoha: 'Nanoha' }),
          minDistances: [
            { name: 'work', distance: 2 },
          ],
        }).trackId
      }

      expect(pickAfter(state)).toBe('madoka1')
      expect(pickAfter(markTrackPlayed(state, 'madoka1'))).toBe('nanoha')
    })
  })

  describe('getCountsGiven (single dimension)', () => {
    it('returns the pool sizes keyed by categoryId', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))
      const counts = getCountsGiven(pool, oneDimension(categories), {})

      expect(counts).toEqual({
        [rockCategory.id]: 2,
        [popCategory.id]: 2,
        [jazzCategory.id]: 1,
      })
    })

    it('includes exhausted categories with count 0', () => {
      const soloCategory = makeCategory('cat-solo', genreIs('solo'))
      const pool = createCategoryPool(
        [
          makeTrack('only', ['solo']),
        ],
        [soloCategory],
        seededRandom(1),
      )
      const drained = pickFromCategories(pool, oneDimension([soloCategory]), { dim: soloCategory.id }, seededRandom(1)).newState
      const counts = getCountsGiven(drained, oneDimension([soloCategory]), {})

      expect(counts).toEqual({ [soloCategory.id]: 0 })
    })
  })

  describe('isCategoryPoolExhausted', () => {
    it('returns false when any category has tracks', () => {
      const pool = createCategoryPool(tracks, categories, seededRandom(1))

      expect(isCategoryPoolExhausted(pool, oneDimension(categories))).toBe(false)
    })

    it('returns true when all categories are empty', () => {
      const soloCategory = makeCategory('cat-solo', genreIs('solo'))
      const pool = createCategoryPool(
        [
          makeTrack('only', ['solo']),
        ],
        [soloCategory],
        seededRandom(1),
      )
      const drained = pickFromCategories(pool, oneDimension([soloCategory]), { dim: soloCategory.id }, seededRandom(1)).newState

      expect(isCategoryPoolExhausted(drained, oneDimension([soloCategory]))).toBe(true)
    })

    it('returns true for an empty pool', () => {
      const pool = createCategoryPool([], categories, seededRandom(1))

      expect(isCategoryPoolExhausted(pool, oneDimension(categories))).toBe(true)
    })

    it('returns true when the last multi-category track is played', () => {
      // One track in two categories — playing from either drains both.
      const catA = makeCategory('cat-a', genreIs('x'))
      const catB = makeCategory('cat-b', genreIs('x'))
      const pool = createCategoryPool([
        makeTrack('a', ['x']),
      ], [catA, catB], seededRandom(1))
      const drained = pickFromCategories(pool, oneDimension([catA, catB]), { dim: catA.id }, seededRandom(1)).newState

      expect(isCategoryPoolExhausted(drained, oneDimension([catA, catB]))).toBe(true)
      expect(drained.categoryPools[catB.id]).toEqual([])
    })
  })

  describe('several dimensions', () => {
    // Difficulty × genre, with a hand-written order. `f` is a series no difficulty claims, so it can
    // never be dealt; `d` is hard action, `e` hard series.
    const difficulty = dimension('difficulty', { easy: 0.5, hard: 2 })
    const genre = dimension('genre', { action: 1, series: 0.8 })
    const dimensions = [difficulty, genre]
    function twoDimensionState(): CategoryPoolState {
      return stateWithPools({
        easy: ['a', 'b', 'c'],
        hard: ['d', 'e'],
        action: ['c', 'a', 'd'],
        series: ['b', 'e', 'f'],
      })
    }

    describe('combinationCandidates', () => {
      it('intersects the pools in the order of the first dimension\'s pool', () => {
        const state = twoDimensionState()

        expect(combinationCandidates(state, [genre, difficulty], { difficulty: 'easy', genre: 'action' }, seededRandom(1))).toEqual(['c', 'a'])
        expect(combinationCandidates(state, dimensions, { difficulty: 'easy', genre: 'action' }, seededRandom(1))).toEqual(['a', 'c'])
        expect(combinationCandidates(state, dimensions, { difficulty: 'easy', genre: 'series' }, seededRandom(1))).toEqual(['b'])
      })

      it('returns a single pool unchanged', () => {
        expect(combinationCandidates(twoDimensionState(), dimensions, { difficulty: 'hard' }, seededRandom(1))).toEqual(['d', 'e'])
      })

      it('yields nothing for an empty choice or an unknown id', () => {
        const state = twoDimensionState()

        expect(combinationCandidates(state, dimensions, {}, seededRandom(1))).toEqual([])
        expect(combinationCandidates(state, dimensions, { difficulty: 'easy', genre: 'nonexistent' }, seededRandom(1))).toEqual([])
        expect(combinationCandidates(state, dimensions, { difficulty: 'nonexistent', genre: 'action' }, seededRandom(1))).toEqual([])
      })
    })

    describe('getCountsGiven', () => {
      it('counts whole pools while nothing is selected', () => {
        expect(getCountsGiven(twoDimensionState(), dimensions, {})).toEqual({
          easy: 3,
          hard: 2,
          action: 3,
          series: 3,
        })
      })

      it('narrows the other dimensions by a selection, never its own', () => {
        expect(getCountsGiven(twoDimensionState(), dimensions, { difficulty: 'easy' })).toEqual({
          easy: 3,
          hard: 2,
          action: 2,
          series: 1,
        })
      })

      it('narrows every dimension by the selections of the others', () => {
        const counts = getCountsGiven(twoDimensionState(), dimensions, {
          difficulty: 'hard',
          genre: 'series',
        })

        expect(counts).toEqual({
          easy: 1,
          hard: 1,
          action: 1,
          series: 1,
        })
      })

      it('ignores the selection of the only dimension', () => {
        const pool = createCategoryPool(tracks, categories, seededRandom(1))

        expect(getCountsGiven(pool, oneDimension(categories), { dim: rockCategory.id }))
          .toEqual(getCountsGiven(pool, oneDimension(categories), {}))
      })
    })

    describe('pickFromCategories', () => {
      it('deals from the intersection, first in the order of the first dimension\'s pool', () => {
        expect(pickFromCategories(twoDimensionState(), [genre, difficulty], { difficulty: 'easy', genre: 'action' }, seededRandom(1)).trackId).toBe('c')
        expect(pickFromCategories(twoDimensionState(), dimensions, { difficulty: 'easy', genre: 'action' }, seededRandom(1)).trackId).toBe('a')
      })

      it('removes the played track from the pools of every dimension', () => {
        const { trackId, newState } = pickFromCategories(twoDimensionState(), dimensions, { difficulty: 'hard', genre: 'series' }, seededRandom(1))

        expect(trackId).toBe('e')
        expect(newState.categoryPools).toEqual({
          easy: ['a', 'b', 'c'],
          hard: ['d'],
          action: ['c', 'a', 'd'],
          series: ['b', 'f'],
        })
        expect(newState.playedTrackIds).toEqual(['e'])
      })

      it('throws when the combination has no common track', () => {
        const state = stateWithPools({
          easy: ['a'],
          series: ['b'],
        })

        expect(() => pickFromCategories(state, dimensions, { difficulty: 'easy', genre: 'series' }, seededRandom(1))).toThrow('exhausted')
      })
    })

    describe('isCategoryPoolExhausted', () => {
      it('is not exhausted while some track spans every dimension', () => {
        expect(isCategoryPoolExhausted(twoDimensionState(), dimensions)).toBe(false)
      })

      it('is exhausted when pools still hold tracks but none spans every dimension', () => {
        const state = stateWithPools({
          easy: ['a'],
          hard: [],
          action: ['b'],
          series: ['f'],
        })

        expect(isCategoryPoolExhausted(state, dimensions)).toBe(true)
      })

      it('is exhausted once the last spanning track is played', () => {
        let state = stateWithPools({
          easy: ['a', 'x'],
          hard: [],
          action: ['a'],
          series: ['y'],
        })
        state = pickFromCategories(state, dimensions, { difficulty: 'easy', genre: 'action' }, seededRandom(1)).newState

        expect(isCategoryPoolExhausted(state, dimensions)).toBe(true)
      })

      it('is exhausted when a dimension holds no categories, or there are no dimensions', () => {
        const state = twoDimensionState()

        expect(isCategoryPoolExhausted(state, [
          difficulty,
          dimension('empty', {}),
        ])).toBe(true)
        expect(isCategoryPoolExhausted(state, [])).toBe(true)
      })
    })

    describe('combinationKey', () => {
      // Literal strings on purpose: games in progress store these keys, so the format itself is the
      // contract — computing the expectation with `combinationKey` would hide a change to it.
      it('sorts the category ids — the keys games in progress have stored', () => {
        expect(combinationKey(dimensions, { genre: 'series', difficulty: 'easy' })).toBe('easy+series')
        expect(combinationKey(dimensions, { difficulty: 'hard', genre: 'action' })).toBe('action+hard')
        expect(combinationKey([genre, difficulty], { difficulty: 'hard', genre: 'action' })).toBe('action+hard')
      })

      it('is the bare id for a single category', () => {
        expect(combinationKey(oneDimension([rockCategory]), { dim: 'cat-rock' })).toBe('cat-rock')
      })
    })

    describe('combinationPoints', () => {
      it('multiplies basePoints by every picked multiplier', () => {
        const contest = [
          dimension('difficulty', { easy: 0.5, medium: 1, hard: 2 }),
          dimension('genre', { action: 1, series: 0.8 }),
        ]

        expect(combinationPoints(50, contest, { difficulty: 'hard', genre: 'series' })).toBe(80)
        expect(combinationPoints(50, contest, { difficulty: 'easy', genre: 'action' })).toBe(25)
      })

      it('rounds only the final product', () => {
        // Rounding after each step would give round(10 × 0.25) = 3, then 3 × 3 = 9.
        expect(combinationPoints(10, [
          dimension('d1', { q: 0.25 }),
          dimension('d2', { t: 3 }),
        ], { d1: 'q', d2: 't' })).toBe(8)
        expect(combinationPoints(5, [
          dimension('d', { half: 0.5 }),
        ], { d: 'half' })).toBe(3)
      })

      it('scales basePoints by the multiplier of a single dimension', () => {
        expect(combinationPoints(10, [
          dimension('d', { hard: 1.5 }),
        ], { d: 'hard' })).toBe(15)
      })

      it('throws on a category its dimension does not hold, and on a dimension without a pick', () => {
        expect(() => combinationPoints(10, dimensions, { difficulty: 'easy', genre: 'nonexistent' })).toThrow('nonexistent')
        // `action` exists, but in the other dimension.
        expect(() => combinationPoints(10, dimensions, { difficulty: 'action', genre: 'series' })).toThrow('action')
        expect(() => combinationPoints(10, dimensions, { difficulty: 'easy' })).toThrow('genre')
      })
    })
  })

  describe('optional dimensions', () => {
    // Decade × Genre, where the genre may be left to chance at ×1.5. `x` is an 80s track no genre
    // claims and `e` a 90s one: neither may ever be dealt, skipped genre or not. `b` sits in both
    // genres, so the union of the genre pools must not count it twice.
    const decade = dimension('decade', { '80s': 1, '90s': 2 })
    const genre: CategoryDimension = {
      ...dimension('genre', { drama: 1, comedy: 0.5 }),
      optional: true,
      skipMultiplier: 1.5,
    }
    const optionalDecade: CategoryDimension = { ...decade, optional: true }
    const dimensions = [decade, genre]
    function filmState(): CategoryPoolState {
      return stateWithPools({
        '80s': ['a', 'x', 'b', 'c'],
        '90s': ['d', 'e'],
        'drama': ['b', 'd'],
        'comedy': ['c', 'a', 'b'],
      })
    }

    describe('combinationCandidates', () => {
      it('takes any category of a skipped dimension, in the order of the picked pool', () => {
        expect(combinationCandidates(filmState(), dimensions, { decade: '80s', genre: SKIP }, seededRandom(1))).toEqual(['a', 'b', 'c'])
        expect(combinationCandidates(filmState(), dimensions, { decade: '80s', genre: 'drama' }, seededRandom(1))).toEqual(['b'])
      })

      it('never deals a track matching no category of the skipped dimension', () => {
        const state = stateWithPools({
          '80s': ['x'],
          '90s': [],
          'drama': [],
          'comedy': [],
        })

        expect(combinationCandidates(state, dimensions, { decade: '80s', genre: SKIP }, seededRandom(1))).toEqual([])
        // The pool is exhausted all the same: `x` spans no genre.
        expect(isCategoryPoolExhausted(state, dimensions)).toBe(true)
      })

      it('deals the deduplicated union when every dimension is left to chance', () => {
        const blind = combinationCandidates(filmState(), [optionalDecade, genre], { decade: SKIP, genre: SKIP }, seededRandom(1))

        // Reshuffled, so only the members are fixed, not their order.
        expect([...blind].sort()).toEqual(['a', 'b', 'c', 'd'])
        expect([
          ...combinationCandidates(filmState(), dimensions, { genre: SKIP }, seededRandom(1)),
        ].sort()).toEqual(['a', 'b', 'c', 'd'])
      })

      it('reshuffles the union of a fully blind choice from the given source', () => {
        const blindDimensions = [optionalDecade, genre]
        const blind = { decade: SKIP, genre: SKIP }

        expect(combinationCandidates(filmState(), blindDimensions, blind, seededRandom(1))).toEqual(['d', 'b', 'a', 'c'])
        expect(combinationCandidates(filmState(), blindDimensions, blind, seededRandom(2))).toEqual(['b', 'd', 'a', 'c'])
      })

      it('draws nothing while a picked category gives the order', () => {
        const forbidden = () => {
          throw new Error('Nothing to draw here')
        }

        expect(combinationCandidates(filmState(), dimensions, { decade: '80s', genre: SKIP }, forbidden)).toEqual(['a', 'b', 'c'])
      })
    })

    describe('hasCandidates', () => {
      const drained: CategoryPoolState = stateWithPools({
        '80s': ['x'],
        '90s': [],
        'drama': [],
        'comedy': ['c'],
      })

      it.each<{ name: string, state: CategoryPoolState, choice: Record<string, string>, expected: boolean }>([
        {
          name: 'a combination with a common track',
          state: filmState(),
          choice: { decade: '80s', genre: 'drama' },
          expected: true,
        },
        {
          name: 'a combination without a common track',
          state: filmState(),
          choice: { decade: '90s', genre: 'comedy' },
          expected: false,
        },
        {
          name: 'one dimension picked',
          state: filmState(),
          choice: { decade: '90s' },
          expected: true,
        },
        {
          name: 'one drained category picked',
          state: drained,
          choice: { decade: '90s' },
          expected: false,
        },
        {
          name: 'a skipped dimension',
          state: filmState(),
          choice: { decade: '90s', genre: SKIP },
          expected: true,
        },
        {
          name: 'a skipped dimension claiming none of the tracks',
          state: drained,
          choice: { decade: '80s', genre: SKIP },
          expected: false,
        },
        {
          name: 'a fully blind choice',
          state: filmState(),
          choice: { decade: SKIP, genre: SKIP },
          expected: true,
        },
        {
          name: 'a fully blind choice with nothing left in common',
          state: drained,
          choice: { decade: SKIP, genre: SKIP },
          expected: false,
        },
        {
          name: 'an empty choice',
          state: filmState(),
          choice: {},
          expected: false,
        },
        {
          name: 'an unknown category',
          state: filmState(),
          choice: { decade: '80s', genre: 'nonexistent' },
          expected: false,
        },
      ])('is $expected for $name, as combinationCandidates', ({ state, choice, expected }) => {
        const contest = [optionalDecade, genre]

        expect(hasCandidates(state, contest, choice)).toBe(expected)
        expect(combinationCandidates(state, contest, choice, seededRandom(1)).length > 0).toBe(expected)
      })
    })

    describe('pickFromCategories', () => {
      it('deals a skipped combination and removes the track from every pool', () => {
        const { trackId, newState } = pickFromCategories(filmState(), dimensions, { decade: '80s', genre: SKIP }, seededRandom(1))

        expect(trackId).toBe('a')
        expect(newState.categoryPools).toEqual({
          '80s': ['x', 'b', 'c'],
          '90s': ['d', 'e'],
          'drama': ['b', 'd'],
          'comedy': ['c', 'b'],
        })
      })

      it('deals a fully blind round from the given source', () => {
        const blindDimensions = [optionalDecade, genre]
        const blind = { decade: SKIP, genre: SKIP }

        expect(pickFromCategories(filmState(), blindDimensions, blind, seededRandom(1)).trackId).toBe('d')
        expect(pickFromCategories(filmState(), blindDimensions, blind, seededRandom(2)).trackId).toBe('b')
      })

      it('plays a contest with one optional dimension fully blind until it runs dry', () => {
        const random = seededRandom(1)
        let state = filmState()
        const dealt: string[] = []
        while (!isCategoryPoolExhausted(state, [genre])) {
          const pick = pickFromCategories(state, [genre], { genre: SKIP }, random)
          dealt.push(pick.trackId)
          state = pick.newState
        }

        expect(dealt.sort()).toEqual(['a', 'b', 'c', 'd'])
      })
    })

    describe('getCountsGiven', () => {
      it('counts the Random tile of an optional dimension under its skip token, and only there', () => {
        const counts = getCountsGiven(filmState(), dimensions, {})

        expect(counts).toEqual({
          '80s': 4,
          '90s': 2,
          'drama': 2,
          'comedy': 3,
          [skipToken('genre')]: 4,
        })
        expect(skipToken('decade') in counts).toBe(false)
      })

      it('narrows the Random tile by a pick in another dimension', () => {
        expect(getCountsGiven(filmState(), dimensions, { decade: '80s' })).toEqual({
          '80s': 4,
          '90s': 2,
          'drama': 1,
          'comedy': 3,
          [skipToken('genre')]: 3,
        })
      })

      it('narrows the other dimensions by a selected Random to the union of its pools', () => {
        // Unlike nothing selected (80s: 4), a skipped genre drops `x`, which no genre claims.
        expect(getCountsGiven(filmState(), dimensions, { genre: SKIP })).toEqual({
          '80s': 3,
          '90s': 1,
          'drama': 2,
          'comedy': 3,
          [skipToken('genre')]: 4,
        })
      })
    })

    describe('playableCombinations', () => {
      it('adds a Random branch to an optional dimension, first in its row', () => {
        expect(playableCombinations(filmState(), dimensions)).toEqual([
          { decade: '80s', genre: SKIP },
          { decade: '80s', genre: 'drama' },
          { decade: '80s', genre: 'comedy' },
          { decade: '90s', genre: SKIP },
          { decade: '90s', genre: 'drama' },
        ])
      })

      it('leaves the fully blind combination out', () => {
        const combinations = playableCombinations(filmState(), [optionalDecade, genre])

        expect(combinations).toContainEqual({ decade: SKIP, genre: 'drama' })
        expect(combinations).not.toContainEqual({ decade: SKIP, genre: SKIP })
        expect(playableCombinations(filmState(), [genre])).toEqual([
          { genre: 'drama' },
          { genre: 'comedy' },
        ])
      })
    })

    describe('isFullyBlind', () => {
      it('holds only when every dimension is left to chance', () => {
        expect(isFullyBlind([optionalDecade, genre], { decade: SKIP, genre: SKIP })).toBe(true)
        expect(isFullyBlind([genre], { genre: SKIP })).toBe(true)
        expect(isFullyBlind(dimensions, { decade: '80s', genre: SKIP })).toBe(false)
        expect(isFullyBlind(dimensions, { genre: SKIP })).toBe(false)
        expect(isFullyBlind([], {})).toBe(false)
      })
    })

    describe('combinationKey', () => {
      it('tells a skipped dimension apart from a picked category', () => {
        expect(combinationKey(dimensions, { decade: '80s', genre: SKIP })).toBe('*genre+80s')
        expect(combinationKey(dimensions, { decade: '80s', genre: 'drama' })).toBe('80s+drama')
      })

      it('gives a stored round the key its choice had', () => {
        expect(roundCombinationKey(['80s'], ['genre'])).toBe(combinationKey(dimensions, { decade: '80s', genre: SKIP }))
        expect(roundCombinationKey(['drama', '80s'])).toBe(combinationKey(dimensions, { decade: '80s', genre: 'drama' }))
      })
    })

    describe('choiceFromCategoryIds', () => {
      it('puts every stored category back into its dimension and marks the skipped ones', () => {
        expect(choiceFromCategoryIds(dimensions, ['80s'], ['genre'])).toEqual({ decade: '80s', genre: SKIP })
        expect(choiceFromCategoryIds(dimensions, ['drama', '80s'])).toEqual({ decade: '80s', genre: 'drama' })
        expect(choiceFromCategoryIds(dimensions, [])).toEqual({})
      })
    })

    describe('combinationPoints', () => {
      it('scores a skipped dimension with its skipMultiplier, rounding once', () => {
        expect(combinationPoints(10, dimensions, { decade: '90s', genre: SKIP })).toBe(30)
        // 5 × 1 × 1.5 = 7.5 — rounded once, at the end.
        expect(combinationPoints(5, dimensions, { decade: '80s', genre: SKIP })).toBe(8)
        expect(combinationPoints(10, [optionalDecade, genre], { decade: SKIP, genre: SKIP })).toBe(15)
      })
    })
  })

  describe('freezeDimensions', () => {
    it('keeps the dimensions and what a game needs of their categories, in order', () => {
      const hard = {
        ...makeCategory('cat-hard', genreIs('x')),
        displayName: 'Hard',
        description: 'Rarely heard',
        multiplier: 2,
      }
      const frozen = freezeDimensions([
        {
          id: 'd1',
          name: 'Difficulty',
          optional: false,
          skipMultiplier: 1,
          categories: [hard, rockCategory],
        },
        {
          id: 'd2',
          name: 'Genre',
          optional: true,
          skipMultiplier: 1.3,
          categories: [],
        },
      ])

      expect(frozen).toEqual([
        {
          id: 'd1',
          name: 'Difficulty',
          optional: false,
          skipMultiplier: 1,
          categories: [
            {
              id: 'cat-hard',
              displayName: 'Hard',
              description: 'Rarely heard',
              match: genreIs('x'),
              multiplier: 2,
            },
            {
              id: rockCategory.id,
              displayName: rockCategory.displayName,
              match: genreIs('rock'),
              multiplier: 1,
            },
          ],
        },
        {
          id: 'd2',
          name: 'Genre',
          optional: true,
          skipMultiplier: 1.3,
          categories: [],
        },
      ])
    })

    it('scores a frozen combination off the multipliers it was started with', () => {
      const medium = {
        ...makeCategory('cat-medium', genreIs('x')),
        multiplier: 2,
      }
      const series = {
        ...makeCategory('cat-series', genreIs('y')),
        multiplier: 0.8,
      }
      const frozen = freezeDimensions([
        {
          id: 'd1',
          name: 'Difficulty',
          optional: false,
          skipMultiplier: 1,
          categories: [medium],
        },
        {
          id: 'd2',
          name: 'Genre',
          optional: false,
          skipMultiplier: 1,
          categories: [series],
        },
      ])
      medium.multiplier = 5

      expect(combinationPoints(50, frozen, { d1: 'cat-medium', d2: 'cat-series' })).toBe(80)
    })
  })

  describe('minimum distance across a whole play-through', () => {
    it.each([1, 2, 3, 4, 5])('keeps five rounds between tracks of one work until the pool cannot honour it (seed %i)', (seed) => {
      // Five "Madoka" tracks against five one-track works. Over ten rounds `distance: 5` lets Madoka
      // through at most twice (1 + floor(9 / 5)), so at least three of its tracks have to break the
      // rule — whatever order `createCategoryPool` shuffled the pool into. Every assertion below
      // holds for every shuffle; the seeds only make a failure repeatable.
      const works: Record<string, string> = {
        m1: 'Madoka',
        m2: 'Madoka',
        m3: 'Madoka',
        m4: 'Madoka',
        m5: 'Madoka',
        n1: 'Nanoha',
        f1: 'Fate',
        s1: 'Symphogear',
        k1: 'Kanon',
        c1: 'Clannad',
      }
      const poolTracks: CategoryPoolTrack[] = Object.entries(works)
        .map(([id, work]) => ({
          id,
          fields: {
            work: [work],
            set: ['all'],
          },
        }))
      const everything = makeCategory('cat-all', {
        all: [
          {
            is: { set: 'all' },
          },
        ],
      })
      const distance = 5
      const context = {
        fieldsById: Object.fromEntries(poolTracks.map(track => [track.id, track.fields])),
        minDistances: [
          { name: 'work', distance },
        ],
      }

      // The pool of each round is kept as it stood *before* the pick, so eligibility can be
      // recomputed from the outside afterwards instead of being read back off the engine.
      const random = seededRandom(seed)
      let state = createCategoryPool(poolTracks, [everything], random)
      const rounds: Array<{ work: string, fallback: boolean, poolBefore: string[] }> = []
      while (!isCategoryPoolExhausted(state, oneDimension([everything]))) {
        const poolBefore = [...state.categoryPools[everything.id]]
        const { trackId, newState, selection } = pickFromCategories(state, oneDimension([everything]), { dim: everything.id }, random, context)
        rounds.push({ work: works[trackId], fallback: selection.fallback, poolBefore })
        state = newState
      }

      /** Rounds between the last play of `work` and the next slot; `undefined` when never played. */
      function roundsSince(work: string, playedSoFar: string[]): number | undefined {
        const lastIndex = playedSoFar.lastIndexOf(work)
        return lastIndex === -1
          ? undefined
          : playedSoFar.length - lastIndex
      }

      expect(rounds).toHaveLength(10)
      rounds.forEach((round, index) => {
        const playedSoFar = rounds.slice(0, index).map(r => r.work)

        // Recomputed from that round's own pool and history — the rule restated by hand, so the
        // check does not depend on anything `selectByMinDistance` reported about itself.
        const hadPlayableTrack = round.poolBefore.some((id) => {
          const gap = roundsSince(works[id], playedSoFar)
          return gap === undefined || gap >= distance
        })

        // The whole point of the fallback: it may happen exactly when nothing playable was left.
        expect(round.fallback).toBe(!hadPlayableTrack)

        if (!round.fallback)
          expect(playedSoFar.slice(-4)).not.toContain(round.work)
      })
      // Three is the floor, not the count: picking the first eligible candidate is not a
      // scheduler, so a shuffle that offers Madoka early can burn a slot and force a fourth
      // fallback. What it may never do is fall back while a legal candidate was available, and
      // that is what the per-round check above asserts.
      expect(rounds.filter(round => round.fallback).length).toBeGreaterThanOrEqual(3)
    })
  })
})
