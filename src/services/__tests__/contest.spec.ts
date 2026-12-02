import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db'
import { ContestService } from '../.'

describe('importCategories', () => {
  beforeEach(async () => {
    await db.categories.clear()
  })

  it('overwrites a category stored under the same display name and clears fields the file drops', async () => {
    await db.categories.add({
      id: crypto.randomUUID(),
      displayName: 'OST',
      match: {
        all: [
          {
            is: { grouping: 'ost' },
          },
        ],
      },
      description: 'old',
      points: 5,
      createdAt: 1,
    })

    const result = await ContestService.importCategories([
      {
        displayName: 'OST',
        match: {
          any: [
            {
              gt: { popularity: 2 },
            },
          ],
        },
      },
      {
        displayName: 'Anime OP',
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
        points: 10,
      },
    ])

    expect(result).toEqual({ created: 1, updated: 1 })

    const stored = await ContestService.getAllCategories()
    const overwritten = stored.find(c => c.displayName === 'OST')!
    expect(overwritten.match).toEqual({
      any: [
        {
          gt: { popularity: 2 },
        },
      ],
    })
    expect(overwritten.points).toBeUndefined()
    expect(overwritten.description).toBeUndefined()
    // The row keeps its identity, so category set members still point at it.
    expect(overwritten.createdAt).toBe(1)
    expect(stored.find(c => c.displayName === 'Anime OP')!.points).toBe(10)
  })
})

describe('setCategorySetValueLimitations', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
  })

  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await expect(ContestService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'work', selfLimit: 1 },
    ])).rejects.toThrow(/work/)

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations).toEqual([])
  })

  it('rejects a duplicate pair limit name inside one entry and leaves the stored row unchanged', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await expect(ContestService.setCategorySetValueLimitations(id, [
      {
        name: 'work',
        selfLimit: 3,
        otherValuesLimit: [
          { name: 'grouping', limit: 1 },
          { name: 'grouping', limit: 2 },
        ],
      },
    ])).rejects.toThrow(/grouping/)

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await ContestService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'album', selfLimit: 2 },
      { name: 'grouping', selfLimit: 1 },
    ])

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations.map(l => l.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('setCategorySetMinDistances', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
  })

  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await expect(ContestService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'work', distance: 2 },
    ])).rejects.toThrow(/work/)

    const stored = (await db.categorySets.get(id))!
    expect(stored.minDistances).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await ContestService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'album', distance: 2 },
      { name: 'grouping', distance: 4 },
    ])

    const stored = (await db.categorySets.get(id))!
    expect(stored.minDistances.map(d => d.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('importCategorySets', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
    await db.categorySetMembers.clear()
  })

  it('replaces both rule arrays of an existing set with what the file says', async () => {
    // An import is an overwrite, and it has to overwrite both arrays: replacing only the
    // proportions would leave the set as a mix of the file's limits and the spacing it had before.
    const id = await ContestService.addCategorySet('Konkurs')
    await ContestService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
    ])
    await ContestService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
    ])

    // No category names in the row, so this cannot land in the "unknown category, leave the set
    // alone" branch — the set really is rewritten here.
    const result = await ContestService.importCategorySets([
      {
        name: 'Konkurs',
        categories: [],
        valueLimitations: [
          { name: 'album', selfLimit: 1 },
        ],
        minDistances: [
          { name: 'album', distance: 3 },
        ],
      },
    ])

    expect(result.created).toBe(0)
    expect(result.updated).toBe(1)
    expect(result.unchangedSets).toEqual([])

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations).toEqual([
      { name: 'album', selfLimit: 1 },
    ])
    expect(stored.minDistances).toEqual([
      { name: 'album', distance: 3 },
    ])
  })

  it('carries the distances of a new set in from the file', async () => {
    const result = await ContestService.importCategorySets([
      {
        name: 'Fresh',
        categories: [],
        valueLimitations: [],
        minDistances: [
          { name: 'work', distance: 5 },
        ],
      },
    ])

    expect(result.created).toBe(1)

    const stored = (await db.categorySets.where('name').equals('Fresh').first())!
    expect(stored.minDistances).toEqual([
      { name: 'work', distance: 5 },
    ])
  })
})
