import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db'
import { parseCategorySetsJSON, serializeCategorySetsJSON } from '@/lib/categoryJson'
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
      multiplier: 0.5,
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
        multiplier: 2,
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
    // A file that drops `multiplier` resets it to the default, it does not delete it.
    expect(overwritten.multiplier).toBe(1)
    expect(overwritten.description).toBeUndefined()
    // The row keeps its identity, so category set members still point at it.
    expect(overwritten.createdAt).toBe(1)
    expect(stored.find(c => c.displayName === 'Anime OP')!.multiplier).toBe(2)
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
        basePoints: 10,
        dimensions: [
          {
            name: 'Categories',
            optional: false,
            skipMultiplier: 1,
            categories: [],
          },
        ],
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
        basePoints: 10,
        dimensions: [
          {
            name: 'Categories',
            optional: false,
            skipMultiplier: 1,
            categories: [],
          },
        ],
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

describe('category set dimensions', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
    await db.categorySetMembers.clear()
  })

  async function membersOf(setId: string) {
    return ContestService.getMembersForSet(setId)
  }

  it('creates a set with one dimension and 10 base points', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    const stored = (await db.categorySets.get(id))!
    expect(stored.basePoints).toBe(10)
    expect(stored.dimensions).toHaveLength(1)
    expect(stored.dimensions[0].name).toBe('Categories')
  })

  it('updates base points and rejects a non-positive value', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await ContestService.updateCategorySet(id, { basePoints: 50 })
    expect((await db.categorySets.get(id))!.basePoints).toBe(50)

    await expect(ContestService.updateCategorySet(id, { basePoints: 0 })).rejects.toThrow(/positive/)
    await expect(ContestService.updateCategorySet(id, { basePoints: Number.NaN })).rejects.toThrow(/positive/)
    expect((await db.categorySets.get(id))!.basePoints).toBe(50)
  })

  it('adds and renames dimensions, rejecting empty and duplicate names', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    const difficultyId = await ContestService.addDimension(id, '  Difficulty  ')
    const stored = (await db.categorySets.get(id))!
    expect(stored.dimensions.map(d => d.name)).toEqual(['Categories', 'Difficulty'])
    expect(stored.dimensions[1].id).toBe(difficultyId)

    await expect(ContestService.addDimension(id, ' ')).rejects.toThrow(/required/)
    await expect(ContestService.addDimension(id, 'Difficulty')).rejects.toThrow(/Difficulty/)

    await ContestService.updateDimension(id, stored.dimensions[0].id, { name: 'Genre' })
    await expect(ContestService.updateDimension(id, difficultyId, { name: 'Genre' })).rejects.toThrow(/Genre/)
    // Renaming a dimension to its own name is not a collision with itself.
    await ContestService.updateDimension(id, difficultyId, { name: 'Difficulty' })

    expect((await db.categorySets.get(id))!.dimensions.map(d => d.name)).toEqual(['Genre', 'Difficulty'])
  })

  it('creates mandatory ×1 dimensions and updates optionality and the skip multiplier', async () => {
    const id = await ContestService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const popularityId = await ContestService.addDimension(id, 'Popularity')
    expect((await db.categorySets.get(id))!.dimensions.map(d => [d.optional, d.skipMultiplier])).toEqual([
      [false, 1],
      [false, 1],
    ])

    await ContestService.updateDimension(id, popularityId, { optional: true, skipMultiplier: 1.3 })
    // A patch touches only the fields it names — a rename keeps the optionality set above.
    await ContestService.updateDimension(id, popularityId, { name: 'Popular?' })

    await expect(ContestService.updateDimension(id, popularityId, { skipMultiplier: 0 })).rejects.toThrow(/positive/)
    await expect(ContestService.updateDimension(id, popularityId, { skipMultiplier: Number.NaN })).rejects.toThrow(/positive/)
    await expect(ContestService.updateDimension(id, crypto.randomUUID(), { optional: true })).rejects.toThrow(/does not exist/)

    expect((await db.categorySets.get(id))!.dimensions).toEqual([
      {
        id: firstId,
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
      },
      {
        id: popularityId,
        name: 'Popular?',
        optional: true,
        skipMultiplier: 1.3,
      },
    ])
  })

  it('removes a dimension with its members and refuses to remove the last one', async () => {
    const id = await ContestService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await ContestService.addDimension(id, 'Difficulty')
    const kept = crypto.randomUUID()
    const dropped = crypto.randomUUID()
    await ContestService.addCategoryToSet(id, firstId, kept)
    await ContestService.addCategoryToSet(id, secondId, dropped)

    await ContestService.removeDimension(id, secondId)

    expect((await db.categorySets.get(id))!.dimensions.map(d => d.id)).toEqual([firstId])
    expect((await membersOf(id)).map(m => m.categoryId)).toEqual([kept])

    await expect(ContestService.removeDimension(id, firstId)).rejects.toThrow(/last dimension/)
    expect((await db.categorySets.get(id))!.dimensions).toHaveLength(1)
    expect(await membersOf(id)).toHaveLength(1)
  })

  it('adds a category to a dimension with its order counted per dimension', async () => {
    const id = await ContestService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await ContestService.addDimension(id, 'Difficulty')
    const [a, b, c] = [
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
    ]

    await ContestService.addCategoryToSet(id, firstId, a)
    await ContestService.addCategoryToSet(id, secondId, b)
    await ContestService.addCategoryToSet(id, firstId, c)

    const members = await membersOf(id)
    expect(members.map(m => [m.categoryId, m.dimensionId, m.order])).toEqual([
      [a, firstId, 0],
      [c, firstId, 1],
      [b, secondId, 0],
    ])
  })

  it('keeps a category in one dimension only and rejects an unknown dimension', async () => {
    const id = await ContestService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await ContestService.addDimension(id, 'Difficulty')
    const category = crypto.randomUUID()

    await ContestService.addCategoryToSet(id, firstId, category)
    await ContestService.addCategoryToSet(id, secondId, category)
    await ContestService.addCategoryToSet(id, firstId, category)

    const members = await membersOf(id)
    expect(members).toHaveLength(1)
    expect(members[0].dimensionId).toBe(firstId)

    await expect(ContestService.addCategoryToSet(id, crypto.randomUUID(), crypto.randomUUID()))
      .rejects
      .toThrow(/does not exist/)
  })

  it('moves a category only within its own dimension', async () => {
    const id = await ContestService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await ContestService.addDimension(id, 'Difficulty')
    const [a, b, c] = [
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
    ]
    await ContestService.addCategoryToSet(id, firstId, a)
    await ContestService.addCategoryToSet(id, firstId, b)
    await ContestService.addCategoryToSet(id, secondId, c)

    await ContestService.moveCategoryInSet(id, b, 'up')
    expect((await membersOf(id)).map(m => m.categoryId)).toEqual([b, a, c])

    // Last in its dimension, even though another dimension follows — nothing to swap with.
    await ContestService.moveCategoryInSet(id, a, 'down')
    // First in its dimension, even though another dimension precedes it.
    await ContestService.moveCategoryInSet(id, c, 'up')
    expect((await membersOf(id)).map(m => [m.categoryId, m.dimensionId, m.order])).toEqual([
      [b, firstId, 0],
      [a, firstId, 1],
      [c, secondId, 0],
    ])
  })
})

describe('category set JSON exchange', () => {
  beforeEach(async () => {
    await db.categories.clear()
    await db.categorySets.clear()
    await db.categorySetMembers.clear()
  })

  async function addNamedCategory(displayName: string) {
    return ContestService.addCategory({
      displayName,
      match: {
        all: [
          {
            is: { grouping: displayName },
          },
        ],
      },
      multiplier: 1,
    })
  }

  async function dimensionsByName(setName: string) {
    const set = (await db.categorySets.where('name').equals(setName).first())!
    const members = await ContestService.getMembersForSet(set.id)
    const categories = await db.categories.toArray()
    const nameOf = (id: string) => categories.find(c => c.id === id)!.displayName
    return {
      set,
      dimensions: set.dimensions.map(d => ({
        name: d.name,
        categories: members.filter(m => m.dimensionId === d.id).map(m => nameOf(m.categoryId)),
      })),
    }
  }

  it('recreates two dimensions and base points from an exported file', async () => {
    for (const name of ['Easy', 'Hard', 'Action', 'Series'])
      await addNamedCategory(name)

    const id = await ContestService.addCategorySet('Konkurs')
    await ContestService.updateCategorySet(id, { basePoints: 50 })
    const genreId = (await db.categorySets.get(id))!.dimensions[0].id
    await ContestService.updateDimension(id, genreId, { name: 'Genre' })
    const difficultyId = await ContestService.addDimension(id, 'Difficulty')
    const idOf = async (name: string) => (await db.categories.where('displayName').equals(name).first())!.id
    await ContestService.addCategoryToSet(id, genreId, await idOf('Series'))
    await ContestService.addCategoryToSet(id, genreId, await idOf('Action'))
    await ContestService.addCategoryToSet(id, difficultyId, await idOf('Easy'))
    await ContestService.addCategoryToSet(id, difficultyId, await idOf('Hard'))

    const json = serializeCategorySetsJSON(await ContestService.exportAllCategorySets())
    const before = await dimensionsByName('Konkurs')

    // Reimport over a set that was flattened in the meantime: the file has to bring it back.
    await ContestService.removeDimension(id, difficultyId)
    await ContestService.updateCategorySet(id, { basePoints: 10 })
    const { rows, errors } = parseCategorySetsJSON(json)
    expect(errors).toEqual([])
    const result = await ContestService.importCategorySets(rows)
    expect(result).toMatchObject({
      created: 0,
      updated: 1,
      unchangedSets: [],
      unknownCategories: [],
    })

    const after = await dimensionsByName('Konkurs')
    expect(after.set.basePoints).toBe(50)
    expect(after.dimensions).toEqual([
      {
        name: 'Genre',
        categories: ['Series', 'Action'],
      },
      {
        name: 'Difficulty',
        categories: ['Easy', 'Hard'],
      },
    ])
    expect(after.dimensions).toEqual(before.dimensions)
    // A dimension the set still had under the same name keeps its id.
    expect(after.set.dimensions[0].id).toBe(genreId)

    // Into an empty library the same file creates the set from scratch.
    await ContestService.deleteCategorySet(id)
    expect((await ContestService.importCategorySets(rows)).created).toBe(1)
    const created = await dimensionsByName('Konkurs')
    expect(created.set.basePoints).toBe(50)
    expect(created.dimensions).toEqual(before.dimensions)
  })

  it('restores optional dimensions and their skip multipliers from an exported file', async () => {
    const id = await ContestService.addCategorySet('Konkurs')
    const decadeId = (await db.categorySets.get(id))!.dimensions[0].id
    await ContestService.updateDimension(id, decadeId, { name: 'Decade' })
    const popularityId = await ContestService.addDimension(id, 'Popularity')
    await ContestService.updateDimension(id, popularityId, { optional: true, skipMultiplier: 1.3 })

    const { rows, errors } = parseCategorySetsJSON(serializeCategorySetsJSON(await ContestService.exportAllCategorySets()))
    expect(errors).toEqual([])

    // The dimension keeps its id on reimport, but the file — not the stored row — decides its rules.
    await ContestService.updateDimension(id, popularityId, { optional: false, skipMultiplier: 1 })
    await ContestService.importCategorySets(rows)
    const settingsOf = async () => (await db.categorySets.where('name').equals('Konkurs').first())!
      .dimensions
      .map(({ name, optional, skipMultiplier }) => ({ name, optional, skipMultiplier }))
    const expected = [
      {
        name: 'Decade',
        optional: false,
        skipMultiplier: 1,
      },
      {
        name: 'Popularity',
        optional: true,
        skipMultiplier: 1.3,
      },
    ]
    expect(await settingsOf()).toEqual(expected)
    expect((await db.categorySets.get(id))!.dimensions[1].id).toBe(popularityId)

    // A set created from the file carries them too.
    await ContestService.deleteCategorySet(id)
    expect((await ContestService.importCategorySets(rows)).created).toBe(1)
    expect(await settingsOf()).toEqual(expected)
  })

  it('leaves an existing set untouched when a dimension names an unknown category', async () => {
    await addNamedCategory('Easy')
    const id = await ContestService.addCategorySet('Konkurs')
    const dimensionId = (await db.categorySets.get(id))!.dimensions[0].id
    await ContestService.addCategoryToSet(id, dimensionId, (await db.categories.toArray())[0].id)

    const result = await ContestService.importCategorySets([
      {
        name: 'Konkurs',
        basePoints: 50,
        dimensions: [
          {
            name: 'Difficulty',
            optional: false,
            skipMultiplier: 1,
            categories: ['Easy'],
          },
          {
            name: 'Genre',
            optional: false,
            skipMultiplier: 1,
            categories: ['Ghost'],
          },
        ],
        valueLimitations: [],
        minDistances: [],
      },
    ])

    expect(result.unchangedSets).toEqual(['Konkurs'])
    expect(result.unknownCategories).toEqual(['Ghost'])
    const after = await dimensionsByName('Konkurs')
    expect(after.set.basePoints).toBe(10)
    expect(after.dimensions).toEqual([
      {
        name: 'Categories',
        categories: ['Easy'],
      },
    ])
  })
})
