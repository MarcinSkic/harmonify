import type { CategoryDimension, CategoryGameState, CombinationChoice, FieldBag } from '../../index'
import { describe, expect, it } from 'vitest'
import {
  blockedKeysOfCurrentTeam,
  completeChoice,
  isCategoryPoolExhausted,
  isLimitBlocked,
  pickBlockReason,
  playCombination,
  SKIP,
  skipToken,
  startCategoryGame,
} from '../../index'
import { seededRandom } from '../seededRandom'

type CategoryPoolState = CategoryGameState['categoryPoolState']

function track(id: string, decade: string, genres: string[]): { id: string, fields: FieldBag } {
  return {
    id,
    fields: {
      decade: [decade],
      genre: genres,
    },
  }
}

/** A category per value of the field the dimension is named after. */
function dimension(field: string, values: string[], optional = false): CategoryDimension {
  return {
    id: field,
    name: field,
    optional,
    skipMultiplier: 1.5,
    categories: values.map(value => ({
      id: value,
      displayName: value,
      multiplier: 1,
      match: {
        all: [
          {
            is: { [field]: value },
          },
        ],
      },
    })),
  }
}

describe('startCategoryGame', () => {
  // `b` and `d` sit in both genres, `x` in none.
  const tracks = [
    track('a', '80s', ['drama']),
    track('b', '80s', ['drama', 'comedy']),
    track('c', '80s', ['comedy']),
    track('d', '90s', ['drama', 'comedy']),
    track('e', '90s', ['drama']),
    track('x', '80s', []),
  ]
  function filmContest(): CategoryDimension[] {
    return [
      dimension('decade', ['80s', '90s']),
      dimension('genre', ['drama', 'comedy'], true),
    ]
  }

  it('builds fixed pools for a fixed seed', () => {
    const { categoryPoolState } = startCategoryGame(tracks, filmContest(), seededRandom(1))

    expect(categoryPoolState.categoryPools).toEqual({
      '80s': ['x', 'b', 'a', 'c'],
      '90s': ['d', 'e'],
      'drama': ['d', 'b', 'a', 'e'],
      'comedy': ['c', 'b', 'd'],
    })
    expect(categoryPoolState.playedTrackIds).toEqual([])
  })

  it('counts every category and the Random tile of an optional dimension only', () => {
    const { categoryPoolState } = startCategoryGame(tracks, filmContest(), seededRandom(1))

    // The Random tile deals 5 tracks, not 4 + 3: a track in two genres counts once. The mandatory
    // decade has no such tile, so no count for it either.
    expect(categoryPoolState.initialCounts).toEqual({
      '80s': 4,
      '90s': 2,
      'drama': 4,
      'comedy': 3,
      [skipToken('genre')]: 5,
    })
  })

  it('gives the game its own copy of the dimensions', () => {
    const contest = filmContest()
    const { dimensions } = startCategoryGame(tracks, contest, seededRandom(1))
    expect(dimensions).toEqual(filmContest())

    contest[0].name = 'Changed'
    contest[1].categories[0].multiplier = 9
    contest[1].categories[0].match = {
      all: [
        {
          is: { genre: 'other' },
        },
      ],
    }
    contest[1].categories.pop()
    contest.pop()

    expect(dimensions).toEqual(filmContest())
  })

  it.each<{ name: string, contest: CategoryDimension[] }>([
    {
      name: 'no track spans every dimension',
      contest: [
        dimension('decade', ['80s']),
        dimension('genre', ['western']),
      ],
    },
    {
      name: 'a dimension has no categories',
      contest: [
        dimension('decade', ['80s']),
        dimension('genre', []),
      ],
    },
    { name: 'there are no dimensions', contest: [] },
  ])('throws when $name', ({ contest }) => {
    expect(() => startCategoryGame(tracks, contest, seededRandom(1)))
      .toThrow('No track in the selected sources matches a category in every dimension')
  })

  it('throws when the pools hold tracks but none in common', () => {
    const disjoint = [
      track('a', '80s', ['comedy']),
      track('b', '90s', ['drama']),
    ]
    const contest = [
      dimension('decade', ['80s']),
      dimension('genre', ['drama']),
    ]

    expect(() => startCategoryGame(disjoint, contest, seededRandom(1)))
      .toThrow('No track in the selected sources matches a category in every dimension')
  })
})

describe('completeChoice', () => {
  const dimensions = [
    dimension('decade', ['80s']),
    dimension('genre', ['drama'], true),
  ]

  it('is the selection once every dimension has a category or is left to chance', () => {
    expect(completeChoice(dimensions, { genre: SKIP, decade: '80s' })).toEqual({ decade: '80s', genre: SKIP })
  })

  it('is undefined while a dimension has no pick, and without dimensions', () => {
    expect(completeChoice(dimensions, { decade: '80s' })).toBeUndefined()
    expect(completeChoice(dimensions, {})).toBeUndefined()
    expect(completeChoice([], {})).toBeUndefined()
  })
})

describe('picking a combination', () => {
  /**
   * Decade × genre, both optional, with a hand-written pool order. Two tracks in every combination,
   * so a single round never empties one.
   */
  function gameState(overrides: Partial<CategoryGameState> = {}): CategoryGameState {
    return {
      dimensions: [
        dimension('decade', ['80s', '90s'], true),
        dimension('genre', ['drama', 'comedy'], true),
      ],
      categoryPoolState: poolState({
        '80s': ['a', 'b', 'c', 'd'],
        '90s': ['e', 'f', 'g', 'h'],
        'drama': ['a', 'b', 'e', 'f'],
        'comedy': ['c', 'd', 'g', 'h'],
      }),
      minDistances: [],
      categoryLimit: 'none',
      currentTeamId: 'red',
      rounds: [],
      ...overrides,
    }
  }

  function poolState(categoryPools: Record<string, string[]>, playedTrackIds: string[] = []): CategoryPoolState {
    return { categoryPools, playedTrackIds, initialCounts: {} }
  }

  function play(game: CategoryGameState, selection: CombinationChoice) {
    return playCombination(game, selection, {}, seededRandom(1))
  }

  function blockReason(game: CategoryGameState, choice: CombinationChoice) {
    return pickBlockReason(game, choice, blockedKeysOfCurrentTeam(game))
  }

  it('deals a track of the combination and says what the round was', () => {
    const result = play(gameState(), { genre: 'drama', decade: '80s' })

    expect(result).toEqual({
      trackId: 'a',
      categoryPoolState: poolState({
        '80s': ['b', 'c', 'd'],
        '90s': ['e', 'f', 'g', 'h'],
        'drama': ['b', 'e', 'f'],
        'comedy': ['c', 'd', 'g', 'h'],
      }, ['a']),
      // In dimension order, not in the order of the selection.
      categoryIds: ['80s', 'drama'],
      skippedDimensionIds: [],
      categoryLimitUsedByTeams: undefined,
    })
  })

  it('lists the dimensions left to chance apart from the picked categories', () => {
    expect(play(gameState(), { genre: 'drama', decade: SKIP }))
      .toMatchObject({
        categoryIds: ['drama'],
        skippedDimensionIds: ['decade'],
      })
    expect(play(gameState(), { genre: SKIP, decade: SKIP }))
      .toMatchObject({
        categoryIds: [],
        skippedDimensionIds: ['decade', 'genre'],
      })
  })

  it('deals a fixed track for a fixed seed, from the start of the game on', () => {
    const tracks = [
      track('a', '80s', ['drama']),
      track('b', '80s', ['drama', 'comedy']),
      track('c', '80s', ['comedy']),
      track('d', '90s', ['drama', 'comedy']),
      track('e', '90s', ['drama']),
      track('x', '80s', []),
    ]
    function firstTrack(seed: number, selection: CombinationChoice) {
      const random = seededRandom(seed)
      const start = startCategoryGame(tracks, gameState().dimensions, random)
      const tracksById = Object.fromEntries(tracks.map(t => [t.id, t]))
      return playCombination(gameState(start), selection, tracksById, random)?.trackId
    }

    expect(firstTrack(1, { decade: '80s', genre: 'drama' })).toBe('b')
    expect(firstTrack(1, { decade: SKIP, genre: SKIP })).toBe('c')
    expect(firstTrack(2, { decade: SKIP, genre: SKIP })).toBe('a')
  })

  it('leaves the game it is given untouched', () => {
    const game = gameState({
      categoryLimit: 'once',
      categoryLimitUsedByTeams: {
        red: ['80s+comedy'],
      },
    })
    const before = structuredClone(game)
    play(game, { decade: '80s', genre: 'drama' })

    expect(game).toEqual(before)
  })

  it('plays nothing while the selection is incomplete', () => {
    expect(play(gameState(), {})).toBeNull()
    expect(play(gameState(), { decade: '80s' })).toBeNull()
  })

  it('plays nothing when no track is left in the combination', () => {
    const game = gameState({
      categoryPoolState: poolState({
        '80s': ['a'],
        '90s': ['g'],
        'drama': ['a'],
        'comedy': ['g'],
      }),
    })

    expect(blockReason(game, { decade: '80s', genre: 'comedy' })).toBe('no-tracks')
    expect(play(game, { decade: '80s', genre: 'comedy' })).toBeNull()
    expect(blockReason(game, { decade: '80s', genre: 'drama' })).toBeNull()
  })

  it('takes the order of the first picked dimension', () => {
    const categoryPoolState = poolState({
      '80s': ['c', 'a'],
      '90s': [],
      'drama': ['a', 'c'],
      'comedy': [],
    })
    const dimensions = gameState().dimensions
    const choice = { decade: '80s', genre: 'drama' }

    expect(play(gameState({ categoryPoolState }), choice)?.trackId).toBe('c')
    expect(play(gameState({
      categoryPoolState,
      dimensions: [...dimensions].reverse(),
    }), choice)?.trackId).toBe('a')
  })

  it('has no tracks for an unknown category, nor for a dimension left to chance that claims none of them', () => {
    const game = gameState({
      categoryPoolState: poolState({
        '80s': ['x'],
        '90s': ['e'],
        'drama': ['e'],
        'comedy': [],
      }),
    })

    expect(blockReason(game, { decade: '70s', genre: 'drama' })).toBe('no-tracks')
    expect(blockReason(game, { decade: '80s', genre: SKIP })).toBe('no-tracks')
    expect(play(game, { decade: '80s', genre: SKIP })).toBeNull()
    expect(play(game, { decade: '90s', genre: SKIP })?.trackId).toBe('e')
  })

  it('plays blind until the pools run dry, each track once and none that matches no category', () => {
    const dimensions = [
      dimension('genre', ['drama', 'comedy'], true),
    ]
    const random = seededRandom(1)
    let { categoryPoolState } = startCategoryGame([
      track('a', '80s', ['drama']),
      track('b', '80s', ['drama', 'comedy']),
      track('c', '80s', ['comedy']),
      track('x', '80s', []),
    ], dimensions, random)

    while (!isCategoryPoolExhausted(categoryPoolState, dimensions))
      categoryPoolState = playCombination(gameState({ dimensions, categoryPoolState }), { genre: SKIP }, {}, random)!.categoryPoolState

    expect([...categoryPoolState.playedTrackIds].sort()).toEqual(['a', 'b', 'c'])
  })

  it('blocks nothing without a limit, whatever was played before', () => {
    const game = gameState({
      rounds: [
        {
          currentTeamId: 'red',
          categoryIds: ['80s', 'drama'],
        },
      ],
      categoryLimitUsedByTeams: {
        red: ['80s+drama'],
      },
    })

    expect(blockedKeysOfCurrentTeam(game)).toEqual(new Set())
    expect(blockReason(game, { decade: '80s', genre: 'drama' })).toBeNull()
  })

  it('names the missing tracks first when the limit blocks the combination too', () => {
    const game = gameState({
      categoryLimit: 'no-streak',
      rounds: [
        {
          currentTeamId: 'red',
          categoryIds: ['80s', 'drama'],
        },
      ],
      categoryPoolState: poolState({
        '80s': [],
        '90s': ['e'],
        'drama': ['e'],
        'comedy': [],
      }),
    })

    expect(blockReason(game, { decade: '80s', genre: 'drama' })).toBe('no-tracks')
  })

  describe('under no-streak', () => {
    const game = gameState({
      categoryLimit: 'no-streak',
      rounds: [
        {
          currentTeamId: 'red',
          categoryIds: ['80s', 'drama'],
        },
        {
          currentTeamId: 'blue',
          categoryIds: ['90s', 'comedy'],
        },
      ],
    })

    it('blocks the last combination of the current team only', () => {
      expect(blockReason(game, { decade: '80s', genre: 'drama' })).toBe('limit')
      expect(play(game, { decade: '80s', genre: 'drama' })).toBeNull()
      expect(play(game, { decade: '90s', genre: 'comedy' })?.trackId).toBe('g')
    })

    it('allows the same category once another dimension changes', () => {
      expect(play(game, { decade: '80s', genre: 'comedy' })?.trackId).toBe('c')
      expect(play(game, { decade: '80s', genre: SKIP })?.trackId).toBe('a')
    })

    it('blocks a repeated combination with a dimension left to chance', () => {
      const partlyBlind = {
        ...game,
        rounds: [
          {
            currentTeamId: 'red',
            categoryIds: ['80s'],
            skippedDimensionIds: ['genre'],
          },
        ],
      }

      expect(blockReason(partlyBlind, { decade: '80s', genre: SKIP })).toBe('limit')
      expect(blockReason(partlyBlind, { decade: '80s', genre: 'drama' })).toBeNull()
    })

    it('blocks nothing before the first round of the team', () => {
      expect(blockedKeysOfCurrentTeam({ ...game, currentTeamId: 'green' })).toEqual(new Set())
    })

    it.each([
      ['a forced track', []],
      [
        'a fully blind round',
        ['decade', 'genre'],
      ],
    ])('blocks nothing after %s, without falling back to an earlier round', (_, skippedDimensionIds) => {
      const rounds = [
        ...game.rounds,
        { currentTeamId: 'red', categoryIds: [], skippedDimensionIds },
      ]

      expect(blockedKeysOfCurrentTeam({ ...game, rounds })).toEqual(new Set())
    })

    // Literal keys on purpose: games in progress store them, so the format itself is the contract.
    it('names a combination by its sorted categories, a single one by its bare id', () => {
      const reversed = {
        ...game,
        dimensions: [...game.dimensions].reverse(),
      }
      expect(blockedKeysOfCurrentTeam(reversed)).toEqual(new Set(['80s+drama']))
      expect(blockReason(reversed, { decade: '80s', genre: 'drama' })).toBe('limit')

      const single = {
        ...game,
        dimensions: [
          dimension('decade', ['80s', '90s']),
        ],
        rounds: [
          {
            currentTeamId: 'red',
            categoryIds: ['80s'],
          },
        ],
      }
      expect(blockedKeysOfCurrentTeam(single)).toEqual(new Set(['80s']))
      expect(blockReason(single, { decade: '80s' })).toBe('limit')
    })

    describe('with little left to play', () => {
      const dimensions = [
        dimension('decade', ['80s', '90s']),
        dimension('genre', ['drama', 'comedy']),
      ]

      it('gives the last combination back once it is the only one with tracks', () => {
        const last = {
          ...game,
          dimensions,
          categoryPoolState: poolState({
            '80s': ['a'],
            '90s': [],
            'drama': ['a'],
            'comedy': [],
          }),
        }

        expect(blockedKeysOfCurrentTeam(last)).toEqual(new Set())
        expect(play(last, { decade: '80s', genre: 'drama' })?.trackId).toBe('a')
      })

      it('gives it back also when the team could still play blind', () => {
        const last = {
          ...game,
          dimensions: [
            dimension('decade', ['80s', '90s'], true),
          ],
          rounds: [
            {
              currentTeamId: 'red',
              categoryIds: ['80s'],
            },
          ],
          categoryPoolState: poolState({
            '80s': ['a'],
            '90s': [],
          }),
        }

        expect(blockReason(last, { decade: SKIP })).toBeNull()
        expect(blockReason(last, { decade: '80s' })).toBeNull()
      })

      it('keeps it blocked while another combination has tracks', () => {
        const two = {
          ...game,
          dimensions,
          categoryPoolState: poolState({
            '80s': ['a'],
            '90s': ['e'],
            'drama': ['a', 'e'],
            'comedy': [],
          }),
        }

        expect(blockReason(two, { decade: '80s', genre: 'drama' })).toBe('limit')
        expect(blockReason(two, { decade: '90s', genre: 'drama' })).toBeNull()
      })
    })

    it('gives the usage back as it was', () => {
      const used = {
        red: ['80s+comedy'],
      }

      expect(play(game, { decade: '90s', genre: 'drama' })?.categoryLimitUsedByTeams).toBeUndefined()
      expect(play({ ...game, categoryLimitUsedByTeams: used }, { decade: '90s', genre: 'drama' })?.categoryLimitUsedByTeams)
        .toEqual(used)
    })
  })

  describe('under once', () => {
    /** Without the Random tiles, so that the four combinations are all there is to use up. */
    function mandatoryGame(overrides: Partial<CategoryGameState> = {}): CategoryGameState {
      return gameState({
        dimensions: [
          dimension('decade', ['80s', '90s']),
          dimension('genre', ['drama', 'comedy']),
        ],
        categoryLimit: 'once',
        ...overrides,
      })
    }

    it('blocks what the team has used and records what it plays, leaving other teams alone', () => {
      const game = mandatoryGame({
        categoryLimitUsedByTeams: {
          red: ['80s+drama'],
          blue: ['80s+comedy'],
        },
      })

      expect(blockReason(game, { decade: '80s', genre: 'drama' })).toBe('limit')
      expect(play(game, { decade: '80s', genre: 'drama' })).toBeNull()
      expect(play(game, { decade: '80s', genre: 'comedy' })?.categoryLimitUsedByTeams).toEqual({
        red: ['80s+drama', '80s+comedy'],
        blue: ['80s+comedy'],
      })
    })

    it('starts the record with the first round', () => {
      expect(play(mandatoryGame(), { decade: '80s', genre: 'drama' })?.categoryLimitUsedByTeams)
        .toEqual({
          red: ['80s+drama'],
        })
    })

    it('starts over once the team has used every playable combination', () => {
      const game = mandatoryGame({
        categoryLimitUsedByTeams: {
          red: ['80s+drama', '80s+comedy', '90s+drama'],
          blue: ['80s+drama'],
        },
      })

      expect(play(game, { decade: '90s', genre: 'comedy' })?.categoryLimitUsedByTeams)
        .toEqual({
          red: [],
          blue: ['80s+drama'],
        })
    })

    it('judges what is playable by the pools after the pick', () => {
      // `g` is the only 90s track and sits in both genres: dealing it as comedy also takes away
      // 90s drama, the one combination the team would have had left.
      const game = mandatoryGame({
        categoryPoolState: poolState({
          '80s': ['a', 'c'],
          '90s': ['g'],
          'drama': ['a', 'g'],
          'comedy': ['c', 'g'],
        }),
        categoryLimitUsedByTeams: {
          red: ['80s+drama', '80s+comedy'],
        },
      })

      expect(play(game, { decade: '90s', genre: 'comedy' })?.categoryLimitUsedByTeams).toEqual({ red: [] })
    })

    it('does not wait for combinations that share no track', () => {
      const game = mandatoryGame({
        categoryPoolState: poolState({
          '80s': ['a', 'b'],
          '90s': ['g', 'h'],
          'drama': ['a', 'b'],
          'comedy': ['g', 'h'],
        }),
        categoryLimitUsedByTeams: {
          red: ['80s+drama'],
        },
      })

      expect(play(game, { decade: '90s', genre: 'comedy' })?.categoryLimitUsedByTeams).toEqual({ red: [] })
    })

    it('waits for the partly blind combinations too, but never for the fully blind one', () => {
      const game = gameState({
        dimensions: [
          dimension('decade', ['80s'], true),
          dimension('genre', ['drama'], true),
        ],
        categoryPoolState: poolState({
          '80s': ['a', 'b', 'c'],
          'drama': ['a', 'b', 'c'],
        }),
        categoryLimit: 'once',
        categoryLimitUsedByTeams: {
          red: ['80s+drama'],
        },
      })
      const afterOne = play(game, { decade: '80s', genre: SKIP })?.categoryLimitUsedByTeams
      expect(afterOne).toEqual({
        red: ['80s+drama', '*genre+80s'],
      })

      expect(play({ ...game, categoryLimitUsedByTeams: afterOne }, { decade: SKIP, genre: 'drama' })?.categoryLimitUsedByTeams)
        .toEqual({ red: [] })
    })

    it('stops blocking once other teams have drained whatever the team had not used', () => {
      const game = mandatoryGame({
        categoryPoolState: poolState({
          '80s': ['a', 'b'],
          '90s': [],
          'drama': ['a', 'b'],
          'comedy': [],
        }),
        categoryLimitUsedByTeams: {
          red: ['80s+drama'],
        },
      })

      expect(blockReason(game, { decade: '80s', genre: 'drama' })).toBeNull()
      expect(play(game, { decade: '80s', genre: 'drama' })).toMatchObject({
        trackId: 'a',
        categoryLimitUsedByTeams: { red: [] },
      })
    })

    it('limits and records a partly blind round', () => {
      const game = gameState({ categoryLimit: 'once' })
      const played = play(game, { decade: '80s', genre: SKIP })
      expect(played?.categoryLimitUsedByTeams).toEqual({
        red: ['*genre+80s'],
      })

      const next = { ...game, categoryLimitUsedByTeams: played?.categoryLimitUsedByTeams }
      expect(blockReason(next, { decade: '80s', genre: SKIP })).toBe('limit')
      expect(blockReason(next, { decade: '80s', genre: 'drama' })).toBeNull()
    })

    it('never blocks a fully blind round and records nothing for it', () => {
      const blind = { decade: SKIP, genre: SKIP }
      const used = {
        red: ['80s+drama'],
      }
      const game = gameState({ categoryLimit: 'once', categoryLimitUsedByTeams: used })

      // Not even by blocked keys that name it outright.
      expect(isLimitBlocked(game.dimensions, blind, new Set(['*decade+*genre']))).toBe(false)
      expect(blockReason(game, blind)).toBeNull()
      expect(play(game, blind)?.categoryLimitUsedByTeams).toEqual(used)
      expect(play(gameState({ categoryLimit: 'once' }), blind)).toMatchObject({
        categoryIds: [],
        categoryLimitUsedByTeams: undefined,
      })
    })

    it('neither blocks nor records without a current team', () => {
      const used = {
        red: ['80s+drama'],
      }
      const game = mandatoryGame({ currentTeamId: undefined, categoryLimitUsedByTeams: used })

      expect(blockedKeysOfCurrentTeam(game)).toEqual(new Set())
      expect(play(game, { decade: '80s', genre: 'drama' })).toMatchObject({
        trackId: 'a',
        categoryLimitUsedByTeams: used,
      })
    })
  })

  describe('with minimum distances', () => {
    const tracksById = Object.fromEntries([
      ['a', 'Madoka'],
      ['b', 'Nanoha'],
      ['madokaBefore', 'Madoka'],
      ['nanohaBefore', 'Nanoha'],
    ].map(([id, work]) => [
      id,
      {
        fields: {
          work: [work],
        },
      },
    ]))
    function dealtAfter(playedTrackIds: string[], distance: number) {
      const { categoryPools } = gameState().categoryPoolState
      const game = gameState({
        categoryPoolState: poolState(categoryPools, playedTrackIds),
        minDistances: [
          { name: 'work', distance },
        ],
      })
      return playCombination(game, { decade: '80s', genre: 'drama' }, tracksById, seededRandom(1))?.trackId
    }

    it('skips a track too close to one played before', () => {
      expect(dealtAfter([], 2)).toBe('a')
      expect(dealtAfter(['madokaBefore'], 2)).toBe('b')
    })

    it('falls back to the least offending track when every one is too close', () => {
      expect(dealtAfter(['nanohaBefore', 'madokaBefore'], 5)).toBe('b')
      expect(dealtAfter(['madokaBefore', 'nanohaBefore'], 5)).toBe('a')
    })
  })
})
