import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * `db.version(8)` turns flat category sets into one-dimension sets: a category's absolute `points`
 * becomes a `multiplier` of the set's `basePoints` (10), so a migrated set scores what it scored
 * before. Unfinished games cannot be resumed under the new model and go; finished games and saved
 * results must survive untouched.
 */
describe('db.version(8) upgrade', () => {
  it('converts points to multipliers, gives every set one dimension and drops unfinished games', async () => {
    const before = new Dexie('harmonifyLibrary')
    before.version(7).stores({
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
    await before.table('categories').bulkAdd([
      {
        id: 'c-20',
        displayName: 'Twenty',
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
        points: 20,
        createdAt: 1,
      },
      {
        id: 'c-7',
        displayName: 'Seven',
        match: {
          all: [
            {
              is: { grouping: 'ed' },
            },
          ],
        },
        points: 7,
        createdAt: 1,
      },
      {
        id: 'c-none',
        displayName: 'None',
        match: {
          all: [
            {
              is: { grouping: 'ost' },
            },
          ],
        },
        createdAt: 1,
      },
      {
        id: 'c-zero',
        displayName: 'Zero',
        match: {
          all: [
            {
              is: { grouping: 'in' },
            },
          ],
        },
        points: 0,
        createdAt: 1,
      },
    ])
    await before.table('categorySets').bulkAdd([
      {
        id: 'set-a',
        name: 'Konkurs',
        valueLimitations: [
          { name: 'work', selfLimit: 3 },
        ],
        minDistances: [
          { name: 'work', distance: 5 },
        ],
        createdAt: 1,
      },
      {
        id: 'set-b',
        name: 'Pusty',
        valueLimitations: [],
        minDistances: [],
        createdAt: 1,
      },
    ])
    await before.table('categorySetMembers').bulkAdd([
      {
        id: 'm1',
        categorySetId: 'set-a',
        categoryId: 'c-20',
        order: 0,
      },
      {
        id: 'm2',
        categorySetId: 'set-a',
        categoryId: 'c-7',
        order: 1,
      },
      {
        id: 'm3',
        categorySetId: 'set-b',
        categoryId: 'c-none',
        order: 0,
      },
      {
        id: 'm-orphan',
        categorySetId: 'set-gone',
        categoryId: 'c-zero',
        order: 0,
      },
    ])
    await before.table('localGames').bulkAdd([
      { id: 'g-setup', status: 'setup', createdAt: 1 },
      { id: 'g-playing', status: 'playing', createdAt: 1 },
      { id: 'g-finished', status: 'finished', createdAt: 1 },
    ])
    const gameResult = {
      id: 'r1',
      createdAt: 1,
      finishedAt: 2,
      gameMode: 'category',
      teams: [
        { id: 't1', name: 'A', totalScore: 20 },
      ],
      rounds: [
        {
          roundNumber: 1,
          categoryId: 'c-20',
          categoryName: 'Twenty',
          categoryPoints: 20,
          teamScores: [],
        },
      ],
      selectedPlaylists: [],
    }
    await before.table('gameResults').add(gameResult)
    before.close()

    const { db } = await import('../index')
    await db.open()

    const categories = new Map((await db.categories.toArray()).map(c => [c.id, c]))
    expect(categories.get('c-20')!.multiplier).toBe(2)
    expect(categories.get('c-7')!.multiplier).toBe(0.7)
    // No points, or a value a positive multiplier cannot express, scores ×1.
    expect(categories.get('c-none')!.multiplier).toBe(1)
    expect(categories.get('c-zero')!.multiplier).toBe(1)
    for (const category of categories.values())
      expect('points' in category).toBe(false)

    const setA = (await db.categorySets.get('set-a'))!
    const setB = (await db.categorySets.get('set-b'))!
    for (const set of [setA, setB]) {
      expect(set.basePoints).toBe(10)
      expect(set.dimensions).toHaveLength(1)
      expect(set.dimensions[0].name).toBe('Categories')
      expect(set.dimensions[0].id).toMatch(UUID)
    }
    expect(setA.dimensions[0].id).not.toBe(setB.dimensions[0].id)
    // The rule arrays of a set ride through untouched.
    expect(setA.valueLimitations).toEqual([
      { name: 'work', selfLimit: 3 },
    ])
    expect(setA.minDistances).toEqual([
      { name: 'work', distance: 5 },
    ])

    const members = new Map((await db.categorySetMembers.toArray()).map(m => [m.id, m]))
    expect(members.get('m1')).toMatchObject({ dimensionId: setA.dimensions[0].id, order: 0 })
    expect(members.get('m2')).toMatchObject({ dimensionId: setA.dimensions[0].id, order: 1 })
    expect(members.get('m3')).toMatchObject({ dimensionId: setB.dimensions[0].id, order: 0 })
    // A member of a set that no longer exists has no dimension to belong to.
    expect(members.has('m-orphan')).toBe(false)

    expect((await db.localGames.toArray()).map(g => g.id)).toEqual(['g-finished'])
    expect(await db.gameResults.get('r1')).toEqual(gameResult)

    db.close()
  })
})
