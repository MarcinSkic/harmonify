import type { CategoryDimension } from '@/engine'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { SKIP } from '@/engine'
import { gameRepository } from '@/repositories'
import { setSession } from '@/services/navidrome'
import { decade, genre, pool, SESSION, startGame, startTeamGame, useGameStores } from './gameFixtures'

describe('localGame store with optional dimensions', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    await db.gameResults.clear()
    setSession(SESSION)
  })

  it('plays 80s · ? and keeps the skipped dimension through to the saved round', async () => {
    const { store, currentGame, picker } = await startGame([
      decade(),
      genre(),
    ])

    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('genre', SKIP)
    const random = picker.pickerDimensions[1].random!
    expect(random.selected).toBe(true)
    expect(random.count).toBe(4)
    expect(random.unfilteredCount).toBe(5)
    expect(random.points).toBe(15)
    expect(picker.selectionPoints).toBe(15)
    expect(picker.selectionBlockReason).toBeNull()

    await store.pickCombination()

    expect(['a', 'b', 'd', 'e']).toContain(currentGame.game!.currentTrackId)
    expect(currentGame.game!.currentCategoryIds).toEqual(['80s'])
    expect(currentGame.game!.currentSkippedDimensionIds).toEqual(['genre'])
    expect(store.currentCategoryInfo).toEqual({ displayName: 'The 80s · ?', points: 15 })

    await store.showAnswer()
    await store.submitScores(new Map([
      [currentGame.game!.teams[0].id, 15],
    ]))

    expect(currentGame.game!.rounds[0]).toMatchObject({
      categoryIds: ['80s'],
      skippedDimensionIds: ['genre'],
      categoryName: 'The 80s · ?',
      categoryPoints: 15,
    })
  })

  it('plays fully blind without using anything up and names it ? · ?', async () => {
    const { store, currentGame, picker } = await startGame([
      decade(true),
      genre(),
    ], 'once')
    const teamId = currentGame.game!.currentTeamId!

    picker.selectInDimension('decade', SKIP)
    picker.selectInDimension('genre', SKIP)
    expect(picker.selectionPoints).toBe(15)
    await store.pickCombination()

    expect(currentGame.game!.currentCategoryIds).toEqual([])
    expect(currentGame.game!.currentSkippedDimensionIds).toEqual(['decade', 'genre'])
    expect(store.currentCategoryInfo).toEqual({ displayName: '? · ?', points: 15 })
    expect(currentGame.game!.categoryLimitUsedByTeams?.[teamId] ?? []).toEqual([])

    // The same blind pick is never blocked, however often it is played.
    await store.startRound()
    picker.selectInDimension('decade', SKIP)
    picker.selectInDimension('genre', SKIP)
    expect(picker.selectionBlockReason).toBeNull()
  })

  it('clears the skipped dimensions on a new round and on a forced track', async () => {
    const { store, currentGame, picker } = await startGame([
      decade(),
      genre(),
    ])

    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('genre', SKIP)
    await store.pickCombination()
    await store.startRound()
    expect(currentGame.game!.currentSkippedDimensionIds).toEqual([])
    expect(store.currentCategoryInfo).toBeUndefined()

    picker.selectInDimension('decade', '90s')
    picker.selectInDimension('genre', SKIP)
    await store.pickCombination()
    const remaining = ['a', 'b', 'c', 'd', 'e'].find(id => !currentGame.game!.categoryPoolState!.playedTrackIds.includes(id))!
    expect(await store.playSpecificTrack(remaining)).toBe('played')
    expect(currentGame.game!.currentCategoryIds).toEqual([])
    expect(currentGame.game!.currentSkippedDimensionIds).toEqual([])
    expect(store.currentCategoryInfo).toBeUndefined()
  })

  it('answers a search for a specific track with the track, the reason it has none, or the candidates', async () => {
    const { store, currentGame } = await startGame([
      decade(),
    ])
    const { navidromeTracks } = currentGame.game!
    navidromeTracks.a.title = 'Same Title'
    navidromeTracks.d.title = 'Same Title (live)'
    navidromeTracks.d.artist = 'Band'
    const ambiguous = {
      type: 'ambiguous',
      candidates: ['Same Title', 'Same Title (live) — Band'],
    }

    expect(store.checkCheatQuery('nothing like it')).toBe('not-found')
    expect(await store.playSpecificTrack('nothing like it')).toBe('not-found')
    expect(store.checkCheatQuery('same title')).toEqual(ambiguous)
    expect(await store.playSpecificTrack('same title')).toEqual(ambiguous)
    expect(currentGame.game!.categoryPoolState!.playedTrackIds).toEqual([])

    expect(store.checkCheatQuery('a')).toBe('available')
    expect(await store.playSpecificTrack('a')).toBe('played')
    expect(store.currentTrack!.id).toBe('a')

    expect(store.checkCheatQuery('a')).toBe('already-played')
    expect(await store.playSpecificTrack('a')).toBe('already-played')
    expect(currentGame.game!.categoryPoolState!.playedTrackIds).toEqual(['a', 'a'])
  })

  it.each<[string, (source: CategoryDimension[]) => void]>([
    [
      'editing',
      (source) => {
        for (const category of source.flatMap(dimension => dimension.categories)) {
          category.displayName = 'Edited'
          category.description = 'Edited'
          category.multiplier = 9
          // In place, so a copy that still shares the nested predicate is caught too.
          if ('all' in category.match) {
            category.match.all[0] = {
              is: { genre: 'edited' },
            }
          }
        }
      },
    ],
    [
      'deleting',
      (source) => {
        for (const dimension of source)
          dimension.categories.length = 0
      },
    ],
  ])('%s the source categories mid-game changes nothing in the game', async (_, change) => {
    const source = [
      decade(),
      genre(),
    ]
    const { store, currentGame, picker } = await startGame(source)
    picker.selectInDimension('decade', '90s')
    picker.selectInDimension('genre', SKIP)
    await store.pickCombination()

    function expectUnchanged() {
      const { store, picker } = useGameStores()
      expect(picker.pickerDimensions.map(dimension => dimension.categories.map(
        ({ displayName, description, multiplier }) => ({ displayName, description, multiplier }),
      ))).toEqual([
        [
          { displayName: 'The 80s', description: 'About 80s', multiplier: 1 },
          { displayName: 'The 90s', description: 'About 90s', multiplier: 1 },
        ],
        [
          { displayName: 'The drama', description: 'About drama', multiplier: 1 },
          { displayName: 'The comedy', description: 'About comedy', multiplier: 1 },
        ],
      ])
      expect(store.currentCategoryInfo).toEqual({ displayName: 'The 90s · ?', points: 15 })
      // The only 90s track in the pool is a drama.
      expect(store.currentTrackMatchingCategories).toEqual([
        { displayName: 'The drama' },
      ])
    }

    expectUnchanged()
    change(source)
    expectUnchanged()

    // Saves the game once more, after the change.
    await store.showAnswer()
    setActivePinia(createPinia())
    expect(await useGameStores().store.resumeGame(currentGame.game!.id)).toBe(true)
    expectUnchanged()
  })

  it('saves a finished game with its Navidrome sources and the played track', async () => {
    const { store, currentGame, picker } = await startGame([
      decade(),
    ], 'none', [
      {
        type: 'playlist',
        id: 'playlist-1',
        name: 'Dramas',
        coverArt: 'cover-playlist-1',
      },
      { type: 'album', id: 'album-1', name: 'Comedies' },
    ])

    picker.selectInDimension('decade', '90s')
    await store.pickCombination()
    await store.showAnswer()
    await store.submitScores(new Map([
      [currentGame.game!.teams[0].id, 10],
    ]))
    await store.finishGame()

    const result = await db.gameResults.get(currentGame.game!.id)
    expect(result!.selectedPlaylists).toEqual([
      { id: 'playlist-1', name: 'Dramas', coverArt: 'cover-playlist-1' },
      { id: 'album-1', name: 'Comedies' },
    ])
    expect(result!.rounds).toHaveLength(1)
    // The only 90s track in the pool.
    expect(result!.rounds[0]).toMatchObject({ trackId: 'c', coverArt: 'cover-c' })

    const saved = JSON.stringify(result)
    for (const secret of [
      SESSION.baseUrl,
      SESSION.username,
      SESSION.subsonicSalt,
      SESSION.subsonicToken,
      SESSION.jwt,
    ])
      expect(saved).not.toContain(secret)
  })
})

describe('the result a score is saved with', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    setSession(SESSION)
  })

  async function resultsOf(red: number, blue: number) {
    const { store, currentGame } = useGameStores()
    const [redTeam, blueTeam] = currentGame.game!.teams
    await store.submitScores(new Map([
      [redTeam.id, red],
      [blueTeam.id, blue],
    ]))
    return currentGame.game!.rounds.at(-1)!.teamScores.map(({ result }) => result)
  }

  it.each([
    {
      red: 15,
      blue: 0,
      results: ['full', 'none'],
    },
    {
      red: 0,
      blue: 15,
      results: ['none', 'full'],
    },
    // Half of 15, rounded, is 8 — a takeover for the other team only.
    {
      red: 8,
      blue: 8,
      results: ['artist', 'takeover'],
    },
    {
      red: 2,
      blue: 7,
      results: ['artist', 'artist'],
    },
  ])('is $results for $red and $blue in a 15-point round of Red', async ({ red, blue, results }) => {
    const { store, picker } = await startTeamGame({ gameMode: 'category' })
    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('genre', SKIP)
    await store.pickCombination()
    expect(store.currentCategoryInfo?.points).toBe(15)

    expect(await resultsOf(red, blue)).toEqual(results)
  })

  it('is what the host said for a team, and read from the points for the others', async () => {
    const { store, currentGame, picker } = await startTeamGame({ gameMode: 'category' })
    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('genre', SKIP)
    await store.pickCombination()

    const [red, blue] = currentGame.game!.teams
    await store.submitScores(
      new Map([
        [red.id, 15],
        [blue.id, 15],
      ]),
      new Map([
        [blue.id, 'takeover'],
      ]),
    )
    expect(currentGame.game!.rounds[0].teamScores.map(({ result }) => result)).toEqual(['full', 'takeover'])
  })

  it('is artist for any points of a forced track', async () => {
    const { store } = await startTeamGame({ gameMode: 'category' })
    await store.playSpecificTrack('a')

    expect(await resultsOf(100, 5)).toEqual(['artist', 'artist'])
  })

  it('is measured against the standard points in a random game', async () => {
    await startTeamGame({ gameMode: 'random', standardPoints: 10 })

    expect(await resultsOf(10, 9)).toEqual(['full', 'artist'])
    expect(await resultsOf(0, 12)).toEqual(['none', 'full'])
  })
})

describe('resuming a game stored by the previous version', () => {
  const TEAM_ID = '22222222-2222-4222-8222-222222222222'

  // Written out rather than made by the store: this is what the browser already holds, down to the
  // fields the app no longer writes.
  const storedSettings = {
    maxRounds: null,
    trackDuration: 20,
    categoryLimit: 'once',
    trackStartMode: 'random',
    randomStartRange: [10, 90],
    overridePlaybackRange: false,
    partialPoints: 2,
    breakDurationBetweenRounds: 3,
    showTrackCategories: true,
    hostSeesAnswer: false,
    generatePlaylistCategories: false,
    generatedCategoryPoints: 10,
    standardPoints: 10,
    saveGame: true,
  }

  function storedRound(trackId: string) {
    return {
      roundNumber: 1,
      trackId,
      trackSourceId: trackId,
      trackName: trackId,
      trackArtists: [],
      albumName: '',
      coverArt: `cover-${trackId}`,
      skippedDimensionIds: [],
      currentTeamId: TEAM_ID,
      currentTeamName: 'Red',
      teamScores: [
        {
          teamId: TEAM_ID,
          teamName: 'Red',
          points: 10,
          result: 'full',
        },
      ],
    }
  }

  function storedGame(id: string) {
    return {
      id,
      createdAt: 1,
      status: 'playing',
      teams: [
        {
          id: TEAM_ID,
          name: 'Red',
          score: 10,
          roundScores: [10],
          disabled: false,
        },
      ],
      currentRound: 1,
      selectedPlaylistIds: [],
      currentTeamId: TEAM_ID,
      currentSkippedDimensionIds: [],
      roundPhase: 'leaderboard',
      source: 'navidrome',
      navidromeTracks: Object.fromEntries(pool.map(t => [t.id, t])),
      navidromeSources: [
        { type: 'album', id: 'album-1', name: 'Comedies' },
      ],
      minDistances: [],
    }
  }

  /** Untyped handle on purpose: the row carries fields `LocalGame` does not have. */
  async function resume(row: { id: string } & Record<string, unknown>) {
    await db.table('localGames').put(row)
    const stores = useGameStores()
    expect(await stores.store.resumeGame(row.id)).toBe(true)
    return stores
  }

  async function scoreAndFinish() {
    const { store, currentGame } = useGameStores()
    await store.showAnswer()
    await store.submitScores(new Map([
      [TEAM_ID, 10],
    ]))
    await store.finishGame()
    return (await db.gameResults.get(currentGame.game!.id))!
  }

  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    await db.gameResults.clear()
    setSession(SESSION)
  })

  it('continues a category game to a saved result', async () => {
    const { store, currentGame, picker } = await resume({
      ...storedGame('33333333-3333-4333-8333-333333333333'),
      settings: { ...storedSettings, gameMode: 'category' },
      trackPoolState: { availableTrackIds: [], playedTrackIds: [] },
      categoryPoolState: {
        categoryPools: {
          '80s': ['b', 'd', 'e'],
          '90s': ['c'],
          'drama': ['c', 'd'],
          'comedy': ['b', 'e'],
        },
        playedTrackIds: ['a'],
        initialCounts: {
          '80s': 4,
          '90s': 1,
          'drama': 3,
          'comedy': 2,
          '*genre': 5,
        },
      },
      currentTrackId: 'a',
      currentCategoryIds: ['80s', 'drama'],
      rounds: [
        {
          ...storedRound('a'),
          categoryIds: ['80s', 'drama'],
          categoryName: 'The 80s · The drama',
          categoryPoints: 10,
        },
      ],
      categoryLimitUsedByTeams: {
        [TEAM_ID]: ['80s+drama'],
      },
      dimensions: [
        decade(),
        genre(),
      ],
      basePoints: 10,
    })
    expect(store.currentTrack?.id).toBe('a')

    await store.nextRound()
    expect(currentGame.game!.currentRound).toBe(2)
    expect(picker.pickerDimensions[1].random).toMatchObject({ count: 4, initialCount: 5 })
    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('genre', 'drama')
    expect(picker.selectionBlockReason).toBe('limit')

    picker.selectInDimension('decade', '90s')
    await store.pickCombination()
    expect(store.currentTrack?.id).toBe('c')

    const result = await scoreAndFinish()
    expect(result.rounds.map(round => round.trackId)).toEqual(['a', 'c'])
    expect(result.teams[0].totalScore).toBe(20)
    expect(result.selectedPlaylists).toEqual([
      { id: 'album-1', name: 'Comedies' },
    ])
  })

  it('continues a random game to a saved result', async () => {
    const { store } = await resume({
      ...storedGame('44444444-4444-4444-8444-444444444444'),
      settings: { ...storedSettings, gameMode: 'random', categoryLimit: 'none' },
      trackPoolState: {
        availableTrackIds: ['b'],
        playedTrackIds: ['a'],
      },
      currentTrackId: 'a',
      rounds: [
        storedRound('a'),
      ],
    })
    expect(store.currentTrack?.id).toBe('a')

    await store.nextRound()
    expect(store.currentTrack?.id).toBe('b')

    const result = await scoreAndFinish()
    expect(result.rounds.map(round => round.trackId)).toEqual(['a', 'b'])
    expect(result.teams[0].totalScore).toBe(20)
  })
})

describe('resumeGame overtaken by another change of the game', () => {
  let answer: () => void

  /** Holds back the answer of the next read of a game until `answer()`; later reads are not delayed. */
  function delayNextRead() {
    const { get } = gameRepository
    vi.spyOn(gameRepository, 'get').mockImplementationOnce(async (id) => {
      const held = new Promise<void>((resolve) => {
        answer = resolve
      })
      const game = await get(id)
      await held
      return game
    })
  }

  /** A category game with the track `a` in play, saved but not held by the returned stores. */
  async function savedGame() {
    const stores = await startGame([
      decade(),
    ])
    await stores.store.playSpecificTrack('a')
    const id = stores.currentGame.game!.id
    stores.store.clearGame()
    return { ...stores, id }
  }

  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    setSession(SESSION)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('leaves the store empty after clearGame', async () => {
    const { store, currentGame, id } = await savedGame()
    delayNextRead()

    const resumed = store.resumeGame(id)
    store.clearGame()
    answer()

    expect(await resumed).toBe('superseded')
    expect(currentGame.game).toBeNull()
    expect(store.currentTrack).toBeNull()
  })

  it('is superseded rather than missing when the game does not exist either', async () => {
    const { store } = useGameStores()
    delayNextRead()

    const resumed = store.resumeGame('missing')
    store.clearGame()
    answer()

    expect(await resumed).toBe('superseded')
    expect(await store.resumeGame('missing')).toBe(false)
  })

  it('leaves the game of a newer resumeGame', async () => {
    const { store, currentGame, picker, id: olderId } = await savedGame()
    const { id: newerId } = await savedGame()
    delayNextRead()

    const older = store.resumeGame(olderId)
    expect(await store.resumeGame(newerId)).toBe(true)
    picker.selectInDimension('decade', '80s')
    answer()

    expect(await older).toBe('superseded')
    expect(currentGame.game!.id).toBe(newerId)
    expect(picker.pickerSelection).toEqual({ decade: '80s' })
  })

  it('leaves the game created in the meantime', async () => {
    const { store, currentGame, picker, id } = await savedGame()
    delayNextRead()

    const resumed = store.resumeGame(id)
    await startGame([
      decade(),
    ])
    const createdId = currentGame.game!.id
    picker.selectInDimension('decade', '80s')
    answer()

    expect(await resumed).toBe('superseded')
    expect(currentGame.game!.id).toBe(createdId)
    expect(store.currentTrack).toBeNull()
    expect(picker.pickerSelection).toEqual({ decade: '80s' })
  })
})

describe('nextRound', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    setSession(SESSION)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('gives the turn to the next team that is not disabled, saving the game once', async () => {
    const { store, currentGame, teams } = await startTeamGame({ gameMode: 'random' }, ['Red', 'Blue', 'Green'])
    const [red, blue, green] = currentGame.game!.teams
    await teams.toggleTeamDisabled(blue.id)
    await teams.setTakeoverTeam(green.id)
    const save = vi.spyOn(gameRepository, 'save')

    await store.nextRound()

    expect(save).toHaveBeenCalledTimes(1)
    const saved = await db.localGames.get(currentGame.game!.id)
    expect(saved).toMatchObject({ currentRound: 2, currentTeamId: green.id })
    expect(saved!.takeoverTeamId).toBeUndefined()

    await store.nextRound()
    expect(currentGame.game!.currentTeamId).toBe(red.id)
  })
})
