import type { CategoryDimension } from '../../schemas'
import { describe, expect, it } from 'vitest'
import { combinationKey, isFullyBlind, roundCombinationKey, SKIP } from '../../combination'
import { dimension, genreIs, makeCategory, oneDimension } from '../fixtures'

describe('several dimensions', () => {
  const difficulty = dimension('difficulty', { easy: 0.5, hard: 2 })
  const genre = dimension('genre', { action: 1, series: 0.8 })
  const dimensions = [difficulty, genre]

  describe('combinationKey', () => {
    // Literal strings on purpose: games in progress store these keys, so the format itself is the
    // contract — computing the expectation with `combinationKey` would hide a change to it.
    it('sorts the category ids — the keys games in progress have stored', () => {
      expect(combinationKey(dimensions, { genre: 'series', difficulty: 'easy' })).toBe('easy+series')
      expect(combinationKey(dimensions, { difficulty: 'hard', genre: 'action' })).toBe('action+hard')
      expect(combinationKey([genre, difficulty], { difficulty: 'hard', genre: 'action' })).toBe('action+hard')
    })

    it('is the bare id for a single category', () => {
      expect(combinationKey(oneDimension([
        makeCategory('cat-rock', genreIs('rock')),
      ]), { dim: 'cat-rock' })).toBe('cat-rock')
    })
  })
})

describe('optional dimensions', () => {
  const decade = dimension('decade', { '80s': 1, '90s': 2 })
  const genre: CategoryDimension = {
    ...dimension('genre', { drama: 1, comedy: 0.5 }),
    optional: true,
    skipMultiplier: 1.5,
  }
  const optionalDecade: CategoryDimension = { ...decade, optional: true }
  const dimensions = [decade, genre]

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
})
