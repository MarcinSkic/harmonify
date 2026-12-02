import type { CategoryPoolState, FrozenDimension } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import { blockedCombinationKeys, recordOnceUsage } from '../categoryLimits'
import { combinationKey, pickFromCategories, playableCombinations } from '../categoryPool'

function dimension(id: string, categoryIds: string[]): FrozenDimension {
  return {
    id,
    name: id,
    categories: categoryIds.map(categoryId => ({ id: categoryId, multiplier: 1 })),
  }
}

function stateWithPools(categoryPools: Record<string, string[]>): CategoryPoolState {
  return {
    categoryPools,
    playedTrackIds: [],
    initialCounts: Object.fromEntries(Object.entries(categoryPools).map(([id, ids]) => [id, ids.length])),
  }
}

function playableKeys(state: CategoryPoolState, dimensions: FrozenDimension[]): string[] {
  return playableCombinations(state, dimensions).map(combinationKey)
}

describe('categoryLimits', () => {
  // Easy × Action and Hard × Series hold tracks; Easy × Series and Hard × Action share none, so
  // they can never be played — the case the product of the dimension sizes got wrong.
  const dimensions = [
    dimension('difficulty', ['easy', 'hard']),
    dimension('genre', ['action', 'series']),
  ]
  function diagonalState(): CategoryPoolState {
    return stateWithPools({
      easy: ['a1', 'a2'],
      hard: ['s1'],
      action: ['a1', 'a2'],
      series: ['s1'],
    })
  }

  describe('playableCombinations', () => {
    it('lists only the combinations that share a track, in dimension order', () => {
      expect(playableCombinations(diagonalState(), dimensions)).toEqual([
        ['easy', 'action'],
        ['hard', 'series'],
      ])
    })

    it('drops a combination once its last common track is played', () => {
      const state = pickFromCategories(diagonalState(), ['hard', 'series']).newState

      expect(playableCombinations(state, dimensions)).toEqual([
        ['easy', 'action'],
      ])
    })

    it('lists every non-empty category with a single dimension', () => {
      const state = stateWithPools({
        rock: ['t1'],
        pop: [],
        jazz: ['t2'],
      })

      expect(playableCombinations(state, [
        dimension('d', ['rock', 'pop', 'jazz']),
      ])).toEqual([
        ['rock'],
        ['jazz'],
      ])
    })

    it('lists nothing without dimensions or with an empty one', () => {
      expect(playableCombinations(diagonalState(), [])).toEqual([])
      expect(playableCombinations(diagonalState(), [
        ...dimensions,
        dimension('empty', []),
      ])).toEqual([])
    })
  })

  describe('blockedCombinationKeys', () => {
    const rounds = [
      {
        currentTeamId: 'red',
        categoryIds: ['hard', 'series'],
      },
      {
        currentTeamId: 'blue',
        categoryIds: ['easy', 'action'],
      },
      {
        currentTeamId: 'red',
        categoryIds: ['hard', 'action'],
      },
      { currentTeamId: 'blue', categoryIds: [] },
    ]

    it('blocks nothing under none', () => {
      expect(blockedCombinationKeys('none', 'red', rounds, {
        red: ['x'],
      }, ['x'])).toEqual(new Set())
    })

    it('blocks the team\'s last combination under no-streak, not its categories', () => {
      const blocked = blockedCombinationKeys('no-streak', 'red', rounds, undefined, [])

      expect(blocked).toEqual(new Set([
        combinationKey(['action', 'hard']),
      ]))
      // Keeping "hard" while changing the genre is allowed.
      expect(blocked.has(combinationKey(['hard', 'series']))).toBe(false)
    })

    it('blocks nothing under no-streak after a forced track or before the team played', () => {
      expect(blockedCombinationKeys('no-streak', 'blue', rounds, undefined, [])).toEqual(new Set())
      expect(blockedCombinationKeys('no-streak', 'green', rounds, undefined, [])).toEqual(new Set())
    })

    it('blocks the used keys of the team under once', () => {
      const used = {
        red: ['a+b'],
        blue: ['c+d'],
      }
      const playable = ['a+b', 'c+d', 'e+f']

      expect(blockedCombinationKeys('once', 'red', rounds, used, playable)).toEqual(new Set(['a+b']))
      expect(blockedCombinationKeys('once', 'green', rounds, used, playable)).toEqual(new Set())
      expect(blockedCombinationKeys('once', 'red', rounds, undefined, playable)).toEqual(new Set())
    })

    it('stops blocking under once when nothing playable is left unused', () => {
      // The team played Easy × Action; another team then drained Hard × Series. The used key would
      // otherwise block the only combination left.
      const state = pickFromCategories(diagonalState(), ['hard', 'series']).newState
      const used = {
        red: [
          combinationKey(['easy', 'action']),
        ],
      }

      expect(blockedCombinationKeys('once', 'red', rounds, used, playableKeys(state, dimensions))).toEqual(new Set())
    })

    it('keeps the single-dimension key the bare category id', () => {
      const blocked = blockedCombinationKeys('no-streak', 'red', [
        {
          currentTeamId: 'red',
          categoryIds: ['cat-rock'],
        },
      ], undefined, [])

      expect(blocked).toEqual(new Set(['cat-rock']))
    })
  })

  describe('recordOnceUsage', () => {
    it('appends a new key', () => {
      expect(recordOnceUsage(['a'], 'b', ['a', 'b', 'c'])).toEqual(['a', 'b'])
    })

    it('does not count the same combination twice', () => {
      expect(recordOnceUsage(['a', 'b'], 'a', ['a', 'b', 'c'])).toEqual(['a', 'b'])
    })

    it('starts over once every playable combination has been used', () => {
      expect(recordOnceUsage(['a', 'b', 'c'], 'd', ['a', 'b', 'c', 'd'])).toEqual([])
    })

    it('starts over when the combinations left unplayed have no tracks', () => {
      // Of the four combinations only the two diagonal ones can ever be played: after both, the
      // product (4) would keep the limit on forever.
      const keys = playableKeys(diagonalState(), dimensions)
      const afterFirst = recordOnceUsage([], combinationKey(['easy', 'action']), keys)

      expect(afterFirst).toEqual([
        combinationKey(['easy', 'action']),
      ])
      expect(recordOnceUsage(afterFirst, combinationKey(['hard', 'series']), keys)).toEqual([])
    })

    it('starts over when nothing is playable any more', () => {
      expect(recordOnceUsage([], 'a', [])).toEqual([])
    })
  })
})
