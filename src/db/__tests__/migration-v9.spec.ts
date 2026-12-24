import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'

/**
 * `db.version(9)` introduces optional dimensions. Dexie never runs Zod defaults on read, so every
 * stored dimension — of a set, and the frozen copy inside an unfinished game — must get
 * `optional: false` and `skipMultiplier: 1` written in, or the engine would read `undefined`.
 * Everything already set stays as it is.
 */
describe('db.version(9) upgrade', () => {
  it('makes every stored dimension mandatory ×1 and gives unfinished games an empty skip list', async () => {
    const before = new Dexie('harmonifyLibrary')
    before.version(8).stores({
      playlists: 'id, name, source, categorySetId, createdAt',
      tracks: 'id, sourceId, name, *playlistIds, *tags, metadataSource, createdAt',
      localGames: 'id, status, createdAt',
      categories: 'id, &displayName',
      linkPreviews: 'url, status, nextRetryAt',
      gameResults: 'id, finishedAt',
      categorySets: 'id, name, createdAt',
      categorySetMembers: 'id, categorySetId, categoryId',
      trackOverlays: 'id',
      overlayFields: 'name',
    })
    await before.open()
    await before.table('categorySets').bulkAdd([
      {
        id: 'set-a',
        name: 'Konkurs',
        dimensions: [
          { id: 'd-decade', name: 'Decade' },
          { id: 'd-genre', name: 'Genre' },
        ],
        basePoints: 50,
        valueLimitations: [],
        minDistances: [
          { name: 'work', distance: 5 },
        ],
        createdAt: 1,
      },
      {
        id: 'set-new',
        name: 'Already migrated',
        dimensions: [
          {
            id: 'd-pop',
            name: 'Popularity',
            optional: true,
            skipMultiplier: 1.3,
          },
        ],
        basePoints: 10,
        valueLimitations: [],
        minDistances: [],
        createdAt: 1,
      },
    ])
    const frozenDimensions = [
      {
        id: 'd-decade',
        name: 'Decade',
        categories: [
          { id: 'c-80s', multiplier: 1 },
        ],
      },
    ]
    await before.table('localGames').bulkAdd([
      {
        id: 'g-category',
        status: 'playing',
        createdAt: 1,
        currentCategoryIds: ['c-80s'],
        dimensions: frozenDimensions,
        basePoints: 50,
      },
      { id: 'g-random', status: 'playing', createdAt: 1 },
      {
        id: 'g-finished',
        status: 'finished',
        createdAt: 1,
        dimensions: frozenDimensions,
      },
    ])
    before.close()

    const { db } = await import('../index')
    await db.open()

    const setA = (await db.categorySets.get('set-a'))!
    expect(setA.dimensions).toEqual([
      {
        id: 'd-decade',
        name: 'Decade',
        optional: false,
        skipMultiplier: 1,
      },
      {
        id: 'd-genre',
        name: 'Genre',
        optional: false,
        skipMultiplier: 1,
      },
    ])
    expect(setA.basePoints).toBe(50)
    expect(setA.minDistances).toEqual([
      { name: 'work', distance: 5 },
    ])
    // A dimension already carrying the fields keeps its own values.
    expect((await db.categorySets.get('set-new'))!.dimensions).toEqual([
      {
        id: 'd-pop',
        name: 'Popularity',
        optional: true,
        skipMultiplier: 1.3,
      },
    ])

    const categoryGame = (await db.localGames.get('g-category'))!
    expect(categoryGame.dimensions).toEqual([
      {
        id: 'd-decade',
        name: 'Decade',
        optional: false,
        skipMultiplier: 1,
        categories: [
          { id: 'c-80s', multiplier: 1 },
        ],
      },
    ])
    expect(categoryGame.currentCategoryIds).toEqual(['c-80s'])
    expect(categoryGame.currentSkippedDimensionIds).toEqual([])

    // A random game froze no dimensions and must not grow any.
    const randomGame = (await db.localGames.get('g-random'))!
    expect(randomGame.dimensions).toBeUndefined()
    expect(randomGame.currentSkippedDimensionIds).toEqual([])

    // A finished game is never resumed, so it is not rewritten.
    expect(await db.localGames.get('g-finished')).toEqual({
      id: 'g-finished',
      status: 'finished',
      createdAt: 1,
      dimensions: frozenDimensions,
    })

    db.close()
  })
})
