import type { CategoryDimension } from '../../index'
import { describe, expect, it } from 'vitest'
import {
  choiceFromCategoryIds,
  combinationPoints,
  getCountsGiven,
  isCategoryPoolExhausted,
  markTrackPlayed,
  playCombination,
  SKIP,
  skipToken,
} from '../../index'
import { dimension, genreIs, makeCategory, oneDimension, stateWithPools } from '../fixtures'
import { seededRandom } from '../seededRandom'

describe('categoryPool', () => {
  const rockCategory = makeCategory('cat-rock', genreIs('rock'))
  const popCategory = makeCategory('cat-pop', genreIs('pop'))
  const jazzCategory = makeCategory('cat-jazz', genreIs('jazz'))
  const categories = [rockCategory, popCategory, jazzCategory]
  function fullState() {
    return stateWithPools({
      [rockCategory.id]: ['t1', 't2'],
      [popCategory.id]: ['t2', 't3'],
      [jazzCategory.id]: ['t4'],
    })
  }

  describe('markTrackPlayed', () => {
    function twoCategoryState() {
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
      function pickAfter(categoryPoolState: typeof state) {
        const tracksById = Object.fromEntries([
          ['madoka1', 'Madoka'],
          ['madoka2', 'Madoka'],
          ['nanoha', 'Nanoha'],
        ].map(([id, work]) => [
          id,
          {
            fields: {
              work: [work],
            },
          },
        ]))
        return playCombination({
          dimensions: oneDimension(categories),
          categoryPoolState,
          minDistances: [
            { name: 'work', distance: 2 },
          ],
          categoryLimit: 'none',
          rounds: [],
        }, { dim: rockCategory.id }, tracksById, seededRandom(1))?.trackId
      }

      expect(pickAfter(state)).toBe('madoka1')
      expect(pickAfter(markTrackPlayed(state, 'madoka1'))).toBe('nanoha')
    })
  })

  describe('getCountsGiven (single dimension)', () => {
    it('returns the pool sizes keyed by categoryId', () => {
      const pool = fullState()
      const counts = getCountsGiven(pool, oneDimension(categories), {})

      expect(counts).toEqual({
        [rockCategory.id]: 2,
        [popCategory.id]: 2,
        [jazzCategory.id]: 1,
      })
    })

    it('includes exhausted categories with count 0', () => {
      const soloCategory = makeCategory('cat-solo', genreIs('solo'))
      const drained = markTrackPlayed(stateWithPools({
        [soloCategory.id]: ['only'],
      }), 'only')
      const counts = getCountsGiven(drained, oneDimension([soloCategory]), {})

      expect(counts).toEqual({ [soloCategory.id]: 0 })
    })
  })

  describe('isCategoryPoolExhausted', () => {
    it('returns false when any category has tracks', () => {
      const pool = fullState()

      expect(isCategoryPoolExhausted(pool, oneDimension(categories))).toBe(false)
    })

    it('returns true when all categories are empty', () => {
      const soloCategory = makeCategory('cat-solo', genreIs('solo'))
      const drained = markTrackPlayed(stateWithPools({
        [soloCategory.id]: ['only'],
      }), 'only')

      expect(isCategoryPoolExhausted(drained, oneDimension([soloCategory]))).toBe(true)
    })

    it('returns true for an empty pool', () => {
      const pool = stateWithPools({
        [rockCategory.id]: [],
        [popCategory.id]: [],
        [jazzCategory.id]: [],
      })

      expect(isCategoryPoolExhausted(pool, oneDimension(categories))).toBe(true)
    })

    it('returns true when the last multi-category track is played', () => {
      // One track in two categories — playing from either drains both.
      const catA = makeCategory('cat-a', genreIs('x'))
      const catB = makeCategory('cat-b', genreIs('x'))
      const drained = markTrackPlayed(stateWithPools({
        [catA.id]: ['a'],
        [catB.id]: ['a'],
      }), 'a')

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
    function twoDimensionState() {
      return stateWithPools({
        easy: ['a', 'b', 'c'],
        hard: ['d', 'e'],
        action: ['c', 'a', 'd'],
        series: ['b', 'e', 'f'],
      })
    }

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
        const pool = fullState()

        expect(getCountsGiven(pool, oneDimension(categories), { dim: rockCategory.id }))
          .toEqual(getCountsGiven(pool, oneDimension(categories), {}))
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
        state = markTrackPlayed(state, 'a')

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
    function filmState() {
      return stateWithPools({
        '80s': ['a', 'x', 'b', 'c'],
        '90s': ['d', 'e'],
        'drama': ['b', 'd'],
        'comedy': ['c', 'a', 'b'],
      })
    }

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
})
