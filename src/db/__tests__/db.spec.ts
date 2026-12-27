import Dexie from 'dexie'
import { beforeEach, expect, it } from 'vitest'
import { db } from '..'

beforeEach(async () => {
  await db.delete()
})

it('opens a clean database with exactly its six tables, leaving the one of earlier versions alone', async () => {
  const row = { id: 'category-1', displayName: 'OST' }
  const old = new Dexie('harmonifyLibrary')
  old.version(9).stores({ categories: 'id, &displayName' })
  await old.table('categories').add(row)
  old.close()

  await db.open()

  expect(db.name).toBe('harmonify')
  expect(db.tables.map(table => table.name).sort()).toEqual([
    'contests',
    'gameResults',
    'linkPreviews',
    'localGames',
    'overlayFields',
    'trackOverlays',
  ])
  expect(await db.contests.count()).toBe(0)

  // Opened without a declared version, so it reports the one it is really stored at.
  const reopened = await new Dexie('harmonifyLibrary').open()
  expect(reopened.verno).toBe(9)
  expect(reopened.tables.map(table => table.name)).toEqual(['categories'])
  expect(await reopened.table('categories').toArray()).toEqual([row])
  reopened.close()
})

it('opens a version 1 database with its other tables kept and `contests` empty', async () => {
  const kept = {
    trackOverlays: { id: 'overlay-1', title: 'Song' },
    overlayFields: { name: 'popularity', type: 'number' },
    localGames: { id: 'game-1', status: 'playing' },
    gameResults: { id: 'result-1', finishedAt: 1 },
    linkPreviews: { url: 'https://example.com/a.png', status: 'fetched' },
  }
  const old = new Dexie('harmonify')
  old.version(1).stores({
    trackOverlays: 'id',
    overlayFields: 'name',
    categorySets: 'id, name',
    localGames: 'id, status',
    gameResults: 'id, finishedAt',
    linkPreviews: 'url, status',
  })
  for (const [table, row] of Object.entries(kept))
    await old.table(table).add(row)
  await old.table('categorySets').add({ id: 'set-1', name: 'Konkurs' })
  old.close()

  await db.open()

  expect(db.verno).toBe(2)
  for (const [table, row] of Object.entries(kept))
    expect(await db.table(table).toArray()).toEqual([row])
  expect(await db.contests.count()).toBe(0)
  // Asked of the browser itself: Dexie's own list would leave the table out either way.
  expect([
    ...db.backendDB().objectStoreNames,
  ]).not.toContain('categorySets')
})
