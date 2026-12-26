import Dexie from 'dexie'
import { expect, it } from 'vitest'
import { db } from '..'

it('opens a clean database with exactly its six tables, leaving the one of earlier versions alone', async () => {
  const row = { id: 'category-1', displayName: 'OST' }
  const old = new Dexie('harmonifyLibrary')
  old.version(9).stores({ categories: 'id, &displayName' })
  await old.table('categories').add(row)
  old.close()

  await db.open()

  expect(db.name).toBe('harmonify')
  expect(db.tables.map(table => table.name).sort()).toEqual([
    'categorySets',
    'gameResults',
    'linkPreviews',
    'localGames',
    'overlayFields',
    'trackOverlays',
  ])
  expect(await db.categorySets.count()).toBe(0)

  // Opened without a declared version, so it reports the one it is really stored at.
  const reopened = await new Dexie('harmonifyLibrary').open()
  expect(reopened.verno).toBe(9)
  expect(reopened.tables.map(table => table.name)).toEqual(['categories'])
  expect(await reopened.table('categories').toArray()).toEqual([row])
  reopened.close()
})
