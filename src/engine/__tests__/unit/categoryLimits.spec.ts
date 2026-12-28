import type { CategoryDimension, CategoryPoolState } from '../../schemas'
import { describe, expect, it } from 'vitest'
import { blockedCombinationKeys, recordOnceUsage } from '../../categoryLimits'
import { pickFromCategories, playableCombinations } from '../../categoryPool'
import { combinationKey } from '../../combination'
import { seededRandom } from '../seededRandom'

function dimension(id: string, categoryIds: string[]): CategoryDimension {
  return {
    id,
    name: id,
    optional: false,
    skipMultiplier: 1,
    categories: categoryIds.map(categoryId => ({
      id: categoryId,
      displayName: categoryId,
      match: {
        all: [
          {
            is: { genre: categoryId },
          },
        ],
      },
      multiplier: 1,
    })),
  }
}

function stateWithPools(categoryPools: Record<string, string[]>): CategoryPoolState {
  return {
    categoryPools,
    playedTrackIds: [],
    initialCounts: Object.fromEntries(Object.entries(categoryPools).map(([id, ids]) => [id, ids.length])),
  }
}

function playableKeys(state: CategoryPoolState, dimensions: CategoryDimension[]): string[] {
  return playableCombinations(state, dimensions).map(choice => combinationKey(dimensions, choice))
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
        { difficulty: 'easy', genre: 'action' },
        { difficulty: 'hard', genre: 'series' },
      ])
    })

    it('drops a combination once its last common track is played', () => {
      const state = pickFromCategories(diagonalState(), dimensions, { difficulty: 'hard', genre: 'series' }, seededRandom(1)).newState

      expect(playableCombinations(state, dimensions)).toEqual([
        { difficulty: 'easy', genre: 'action' },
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
        { d: 'rock' },
        { d: 'jazz' },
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
      const blocked = blockedCombinationKeys('no-streak', 'red', rounds, undefined, ['action+hard', 'hard+series'])

      expect(blocked).toEqual(new Set([
        'action+hard',
      ]))
      // Keeping "hard" while changing the genre is allowed.
      expect(blocked.has('hard+series')).toBe(false)
    })

    it('blocks nothing under no-streak after a forced track or before the team played', () => {
      expect(blockedCombinationKeys('no-streak', 'blue', rounds, undefined, [])).toEqual(new Set())
      expect(blockedCombinationKeys('no-streak', 'green', rounds, undefined, [])).toEqual(new Set())
    })

    it('stops blocking under no-streak when the last combination is the only playable one', () => {
      expect(blockedCombinationKeys('no-streak', 'red', rounds, undefined, ['action+hard'])).toEqual(new Set())
      expect(blockedCombinationKeys('no-streak', 'red', rounds, undefined, ['action+easy'])).toEqual(new Set(['action+hard']))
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
      const state = pickFromCategories(diagonalState(), dimensions, { difficulty: 'hard', genre: 'series' }, seededRandom(1)).newState
      const used = {
        red: [
          'action+easy',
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
      ], undefined, ['cat-rock', 'cat-pop'])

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
      const afterFirst = recordOnceUsage([], 'action+easy', keys)

      expect(afterFirst).toEqual([
        'action+easy',
      ])
      expect(recordOnceUsage(afterFirst, 'hard+series', keys)).toEqual([])
    })

    it('starts over when nothing is playable any more', () => {
      expect(recordOnceUsage([], 'a', [])).toEqual([])
    })
  })

  describe('optional dimensions', () => {
    // Decade × Genre with the genre optional: `80s+*` and `80s+drama` are both playable, and they are
    // different combinations. 90s × comedy shares no track.
    const decade = dimension('decade', ['80s', '90s'])
    const genre: CategoryDimension = {
      ...dimension('genre', ['drama', 'comedy']),
      optional: true,
    }
    const filmDimensions = [decade, genre]
    function filmState(): CategoryPoolState {
      return stateWithPools({
        '80s': ['a', 'b'],
        '90s': ['c'],
        'drama': ['a', 'c'],
        'comedy': ['b'],
      })
    }

    it('lists the partially skipped combinations as playable keys of their own', () => {
      expect(playableKeys(filmState(), filmDimensions)).toEqual([
        '*genre+80s',
        '80s+drama',
        '80s+comedy',
        '*genre+90s',
        '90s+drama',
      ])
    })

    it('never lists the fully blind combination, so it cannot hold back a once reset', () => {
      const allOptional = [
        { ...decade, optional: true },
        genre,
      ]
      const keys = playableKeys(filmState(), allOptional)

      expect(keys).not.toContain('*decade+*genre')
      expect(keys).toContain('*decade+drama')
      expect(recordOnceUsage(keys.slice(0, -1), keys.at(-1)!, keys)).toEqual([])
    })

    it('blocks 80s+* under no-streak after it, but not 80s+drama — and the other way round', () => {
      const afterSkipped = blockedCombinationKeys('no-streak', 'red', [
        {
          currentTeamId: 'red',
          categoryIds: ['80s'],
          skippedDimensionIds: ['genre'],
        },
      ], undefined, playableKeys(filmState(), filmDimensions))
      const afterDrama = blockedCombinationKeys('no-streak', 'red', [
        {
          currentTeamId: 'red',
          categoryIds: ['80s', 'drama'],
          skippedDimensionIds: [],
        },
      ], undefined, playableKeys(filmState(), filmDimensions))

      expect(afterSkipped).toEqual(new Set(['*genre+80s']))
      expect(afterDrama).toEqual(new Set(['80s+drama']))
    })

    it('blocks nothing under no-streak after a fully blind round, without falling back to an earlier one', () => {
      const blocked = blockedCombinationKeys('no-streak', 'red', [
        {
          currentTeamId: 'red',
          categoryIds: ['80s', 'drama'],
          skippedDimensionIds: [],
        },
        {
          currentTeamId: 'red',
          categoryIds: [],
          skippedDimensionIds: ['decade', 'genre'],
        },
      ], undefined, [])

      expect(blocked).toEqual(new Set())
    })

    it('blocks the partial combinations a team used under once, and resets only after them too', () => {
      const playable = playableKeys(filmState(), filmDimensions)
      const everyFull = ['80s+drama', '80s+comedy', '90s+drama']

      // Every full combination is used, but `80s+*` and `90s+*` are not: no reset yet.
      expect(blockedCombinationKeys('once', 'red', [], { red: everyFull }, playable)).toEqual(new Set(everyFull))

      const afterSkipped = recordOnceUsage(everyFull, '*genre+80s', playable)
      expect(afterSkipped).toEqual([...everyFull, '*genre+80s'])
      expect(recordOnceUsage(afterSkipped, '*genre+90s', playable)).toEqual([])
    })
  })
})
