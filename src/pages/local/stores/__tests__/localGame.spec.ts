import type { Category, FieldMinDistance } from '@/db/schemas'
import type { DimensionWithCategories } from '@/pages/local/engine/categoryPool'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db'
import { localGameSettingsSchema } from '@/db/schemas'
import { SKIP } from '@/pages/local/engine/categoryPool'
import { setSession } from '@/services/navidrome'
import { useLocalGameStore } from '../localGame'

const SESSION = {
  baseUrl: 'http://192.168.1.10:4533',
  username: 'admin',
  subsonicSalt: 'c19b2d',
  subsonicToken: 'token',
  jwt: 'jwt',
  serverVersion: '0.63.2',
}

/** Named differently from its id, so a test notices an id shown in place of a name. */
function category(id: string, field: string, value: string): Category {
  return {
    id,
    displayName: `The ${id}`,
    description: `About ${id}`,
    match: {
      all: [
        {
          is: { [field]: value },
        },
      ],
    },
    multiplier: 1,
    createdAt: 0,
  }
}

function track(id: string, decade: string, genre: string): FrozenNavidromeTrack {
  return {
    id,
    overlayKey: id,
    title: id,
    coverArt: `cover-${id}`,
    playbackRange: null,
    fields: {
      decade: [decade],
      genre: [genre],
    },
  }
}

// a, d: 80s drama; b, e: 80s comedy; c: 90s drama. Two of each 80s genre, so a pick of one 80s
// track never empties a whole 80s combination.
const pool = [
  track('a', '80s', 'drama'),
  track('b', '80s', 'comedy'),
  track('c', '90s', 'drama'),
  track('d', '80s', 'drama'),
  track('e', '80s', 'comedy'),
]

function decade(optional = false): DimensionWithCategories {
  return {
    id: 'decade',
    name: 'Decade',
    optional,
    skipMultiplier: 1,
    categories: [
      category('80s', 'decade', '80s'),
      category('90s', 'decade', '90s'),
    ],
  }
}

function genre(): DimensionWithCategories {
  return {
    id: 'genre',
    name: 'Genre',
    optional: true,
    skipMultiplier: 1.5,
    categories: [
      category('drama', 'genre', 'drama'),
      category('comedy', 'genre', 'comedy'),
    ],
  }
}

async function startGame(
  dimensions: DimensionWithCategories[],
  categoryLimit: 'none' | 'no-streak' | 'once' = 'none',
  sources: NavidromeGameSourceRef[] = [],
) {
  const store = useLocalGameStore()
  const settings = localGameSettingsSchema.parse({
    trackDuration: 30,
    gameMode: 'category',
    hostSeesAnswer: false,
    maxRounds: null,
    categoryLimit,
  })
  const noDistances: FieldMinDistance[] = []
  await store.createNavidromeGame([
    { name: 'Red' },
  ], settings, sources, dimensions, 10, pool, noDistances)
  await store.startRound()
  return store
}

describe('localGame store with optional dimensions', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    await db.gameResults.clear()
    setSession(SESSION)
  })

  it('offers a Random tile only in an optional dimension, counted from the start', async () => {
    const store = await startGame([
      decade(),
      genre(),
    ])
    const [decadeTiles, genreTiles] = store.pickerDimensions

    expect(decadeTiles.optional).toBe(false)
    expect(decadeTiles.random).toBeUndefined()
    expect(genreTiles.optional).toBe(true)
    expect(genreTiles.random).toEqual({
      count: 5,
      unfilteredCount: 5,
      initialCount: 5,
      skipMultiplier: 1.5,
      points: undefined,
      selected: false,
      disabledReason: null,
    })
  })

  it('ignores Random in a mandatory dimension', async () => {
    const store = await startGame([
      decade(),
      genre(),
    ])

    // With the genre picked, a Random decade would complete a playable choice — it must not take.
    store.selectInDimension('genre', 'drama')
    store.selectInDimension('decade', SKIP)
    expect(store.selectionBlockReason).toBe('incomplete')

    // An earlier pick in the dimension stands.
    store.selectInDimension('decade', '80s')
    store.selectInDimension('decade', SKIP)
    expect(store.pickerDimensions[0].categories.find(tile => tile.id === '80s')!.selected).toBe(true)
    expect(store.selectionBlockReason).toBeNull()
  })

  it('plays 80s · ? and keeps the skipped dimension through to the saved round', async () => {
    const store = await startGame([
      decade(),
      genre(),
    ])

    store.selectInDimension('decade', '80s')
    store.selectInDimension('genre', SKIP)
    const random = store.pickerDimensions[1].random!
    expect(random.selected).toBe(true)
    expect(random.count).toBe(4)
    expect(random.unfilteredCount).toBe(5)
    expect(random.points).toBe(15)
    expect(store.selectionPoints).toBe(15)
    expect(store.selectionBlockReason).toBeNull()

    await store.pickCombination()

    expect(['a', 'b', 'd', 'e']).toContain(store.game!.currentTrackId)
    expect(store.game!.currentCategoryIds).toEqual(['80s'])
    expect(store.game!.currentSkippedDimensionIds).toEqual(['genre'])
    expect(store.currentCategoryInfo).toEqual({ displayName: 'The 80s · ?', points: 15 })

    await store.showAnswer()
    await store.submitScores(new Map([
      [store.game!.teams[0].id, 15],
    ]))

    expect(store.game!.rounds[0]).toMatchObject({
      categoryIds: ['80s'],
      skippedDimensionIds: ['genre'],
      categoryName: 'The 80s · ?',
      categoryPoints: 15,
    })
  })

  it('uses up 80s · ? under once, but not 80s · drama', async () => {
    const store = await startGame([
      decade(),
      genre(),
    ], 'once')
    const teamId = store.game!.currentTeamId!

    store.selectInDimension('decade', '80s')
    store.selectInDimension('genre', SKIP)
    await store.pickCombination()
    expect(store.game!.categoryLimitUsedByTeams?.[teamId]).toEqual(['*genre+80s'])

    await store.startRound()
    store.selectInDimension('decade', '80s')
    const genreTiles = store.pickerDimensions[1]
    expect(genreTiles.random!.disabledReason).toBe('limit')
    expect(genreTiles.categories.find(tile => tile.id === 'drama')!.disabledReason).toBeNull()
  })

  it('plays fully blind without using anything up and names it ? · ?', async () => {
    const store = await startGame([
      decade(true),
      genre(),
    ], 'once')
    const teamId = store.game!.currentTeamId!

    store.selectInDimension('decade', SKIP)
    store.selectInDimension('genre', SKIP)
    expect(store.selectionPoints).toBe(15)
    await store.pickCombination()

    expect(store.game!.currentCategoryIds).toEqual([])
    expect(store.game!.currentSkippedDimensionIds).toEqual(['decade', 'genre'])
    expect(store.currentCategoryInfo).toEqual({ displayName: '? · ?', points: 15 })
    expect(store.game!.categoryLimitUsedByTeams?.[teamId] ?? []).toEqual([])

    // The same blind pick is never blocked, however often it is played.
    await store.startRound()
    store.selectInDimension('decade', SKIP)
    store.selectInDimension('genre', SKIP)
    expect(store.selectionBlockReason).toBeNull()
  })

  it('clears the skipped dimensions on a new round and on a forced track', async () => {
    const store = await startGame([
      decade(),
      genre(),
    ])

    store.selectInDimension('decade', '80s')
    store.selectInDimension('genre', SKIP)
    await store.pickCombination()
    await store.startRound()
    expect(store.game!.currentSkippedDimensionIds).toEqual([])
    expect(store.currentCategoryInfo).toBeUndefined()

    store.selectInDimension('decade', '90s')
    store.selectInDimension('genre', SKIP)
    await store.pickCombination()
    const remaining = ['a', 'b', 'c', 'd', 'e'].find(id => !store.game!.categoryPoolState!.playedTrackIds.includes(id))!
    expect(await store.playSpecificTrack(remaining)).toBe('played')
    expect(store.game!.currentCategoryIds).toEqual([])
    expect(store.game!.currentSkippedDimensionIds).toEqual([])
    expect(store.currentCategoryInfo).toBeUndefined()
  })

  it.each<[string, (source: DimensionWithCategories[]) => void]>([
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
    const store = await startGame(source)
    store.selectInDimension('decade', '90s')
    store.selectInDimension('genre', SKIP)
    await store.pickCombination()

    function expectUnchanged(current: typeof store) {
      expect(current.pickerDimensions.map(dimension => dimension.categories.map(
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
      expect(current.currentCategoryInfo).toEqual({ displayName: 'The 90s · ?', points: 15 })
      // The only 90s track in the pool is a drama.
      expect(current.currentTrackMatchingCategories).toEqual([
        { displayName: 'The drama' },
      ])
    }

    expectUnchanged(store)
    change(source)
    expectUnchanged(store)

    // Saves the game once more, after the change.
    await store.showAnswer()
    setActivePinia(createPinia())
    const resumed = useLocalGameStore()
    expect(await resumed.resumeGame(store.game!.id)).toBe(true)
    expectUnchanged(resumed)
  })

  it('saves a finished game with its Navidrome sources and the played track', async () => {
    const store = await startGame([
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

    store.selectInDimension('decade', '90s')
    await store.pickCombination()
    await store.showAnswer()
    await store.submitScores(new Map([
      [store.game!.teams[0].id, 10],
    ]))
    await store.finishGame()

    const result = await db.gameResults.get(store.game!.id)
    expect(result!.selectedPlaylists).toEqual([
      { id: 'playlist-1', name: 'Dramas', coverArt: 'cover-playlist-1' },
      { id: 'album-1', name: 'Comedies' },
    ])
    expect(result!.rounds).toHaveLength(1)
    // The only 90s track in the pool.
    expect(result!.rounds[0]).toMatchObject({ trackId: 'c', trackSourceId: 'c', coverArt: 'cover-c' })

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
