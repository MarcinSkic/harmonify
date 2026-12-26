import type { ParsedCategorySet } from '@/lib/contestJson'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { parseCategorySetsJSON, serializeCategorySetsJSON } from '@/lib/contestJson'
import { ContestService } from '../.'

type CategoryInput = ContestService.CategoryInput

beforeEach(async () => {
  await db.categorySets.clear()
})

function categoryInput(displayName: string, overrides: Partial<CategoryInput> = {}): CategoryInput {
  return {
    displayName,
    match: {
      all: [
        {
          is: { grouping: displayName },
        },
      ],
    },
    multiplier: 1,
    ...overrides,
  }
}

function fileSet(name: string, overrides: Partial<ParsedCategorySet> = {}): ParsedCategorySet {
  return {
    name,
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
    minDistances: [],
    ...overrides,
  }
}

async function getSet(id: string) {
  return (await db.categorySets.get(id))!
}

/** Category names per dimension, in display order. */
async function namesIn(setId: string): Promise<string[][]> {
  return (await getSet(setId)).dimensions.map(d => d.categories.map(c => c.displayName))
}

/** A set with two dimensions; returns their ids. */
async function addTwoDimensions() {
  const id = await ContestService.addCategorySet('Konkurs')
  const firstId = (await getSet(id)).dimensions[0].id
  const secondId = await ContestService.addDimension(id, 'Difficulty')
  return { id, firstId, secondId }
}

describe('category set names', () => {
  it('trims the name of a new and of a renamed set', async () => {
    const id = await ContestService.addCategorySet('  Konkurs ')
    expect((await getSet(id)).name).toBe('Konkurs')

    await ContestService.updateCategorySet(id, { name: ' Finał ' })
    expect((await getSet(id)).name).toBe('Finał')
  })

  it('rejects an empty name and one another set holds', async () => {
    await ContestService.addCategorySet('Taken')
    const id = await ContestService.addCategorySet('Konkurs')

    for (const [name, message] of [
      ['  ', /required/],
      [' Taken ', /"Taken" already exists/],
    ] as const) {
      await expect(ContestService.addCategorySet(name)).rejects.toThrow(message)
      await expect(ContestService.updateCategorySet(id, { name })).rejects.toThrow(message)
    }
    // Keeping its own name is not a collision with itself.
    await ContestService.updateCategorySet(id, { name: 'Konkurs' })

    expect((await ContestService.getAllCategorySets()).map(set => set.name)).toEqual(['Konkurs', 'Taken'])
  })
})

describe('setCategorySetValueLimitations', () => {
  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await expect(ContestService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'work', selfLimit: 1 },
    ])).rejects.toThrow(/work/)

    expect((await getSet(id)).valueLimitations).toEqual([])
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

    expect((await getSet(id)).valueLimitations).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await ContestService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'album', selfLimit: 2 },
      { name: 'grouping', selfLimit: 1 },
    ])

    expect((await getSet(id)).valueLimitations.map(l => l.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('setCategorySetMinDistances', () => {
  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await expect(ContestService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'work', distance: 2 },
    ])).rejects.toThrow(/work/)

    expect((await getSet(id)).minDistances).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await ContestService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'album', distance: 2 },
      { name: 'grouping', distance: 4 },
    ])

    expect((await getSet(id)).minDistances.map(d => d.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('category set dimensions', () => {
  it('creates a set with one dimension and 10 base points', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    const stored = await getSet(id)
    expect(stored.basePoints).toBe(10)
    expect(stored.dimensions).toEqual([
      {
        id: expect.any(String),
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
        categories: [],
      },
    ])
  })

  it('updates base points and rejects a non-positive value', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    await ContestService.updateCategorySet(id, { basePoints: 50 })
    expect((await getSet(id)).basePoints).toBe(50)

    await expect(ContestService.updateCategorySet(id, { basePoints: 0 })).rejects.toThrow(/positive/)
    await expect(ContestService.updateCategorySet(id, { basePoints: Number.NaN })).rejects.toThrow(/positive/)
    expect((await getSet(id)).basePoints).toBe(50)
  })

  it('adds and renames dimensions, rejecting empty and duplicate names', async () => {
    const id = await ContestService.addCategorySet('Konkurs')

    const difficultyId = await ContestService.addDimension(id, '  Difficulty  ')
    const stored = await getSet(id)
    expect(stored.dimensions.map(d => d.name)).toEqual(['Categories', 'Difficulty'])
    expect(stored.dimensions[1].id).toBe(difficultyId)

    await expect(ContestService.addDimension(id, ' ')).rejects.toThrow(/required/)
    await expect(ContestService.addDimension(id, 'Difficulty')).rejects.toThrow(/Difficulty/)

    await ContestService.updateDimension(id, stored.dimensions[0].id, { name: 'Genre' })
    await expect(ContestService.updateDimension(id, difficultyId, { name: 'Genre' })).rejects.toThrow(/Genre/)
    // Renaming a dimension to its own name is not a collision with itself.
    await ContestService.updateDimension(id, difficultyId, { name: 'Difficulty' })

    expect((await getSet(id)).dimensions.map(d => d.name)).toEqual(['Genre', 'Difficulty'])
  })

  it('updates optionality and the skip multiplier, keeping the categories', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    await ContestService.addCategoryToSet(id, secondId, categoryInput('Easy'))

    await ContestService.updateDimension(id, secondId, { optional: true, skipMultiplier: 1.3 })
    // A patch touches only the fields it names — a rename keeps the optionality set above.
    await ContestService.updateDimension(id, secondId, { name: 'Hard?' })

    await expect(ContestService.updateDimension(id, secondId, { skipMultiplier: 0 })).rejects.toThrow(/positive/)
    await expect(ContestService.updateDimension(id, secondId, { skipMultiplier: Number.NaN })).rejects.toThrow(/positive/)
    await expect(ContestService.updateDimension(id, crypto.randomUUID(), { optional: true })).rejects.toThrow(/does not exist/)

    expect((await getSet(id)).dimensions).toEqual([
      {
        id: firstId,
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
        categories: [],
      },
      {
        id: secondId,
        name: 'Hard?',
        optional: true,
        skipMultiplier: 1.3,
        categories: [
          {
            ...categoryInput('Easy'),
            id: expect.any(String),
          },
        ],
      },
    ])
  })

  it('removes a dimension with its categories and refuses to remove the last one', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    await ContestService.addCategoryToSet(id, firstId, categoryInput('Kept'))
    await ContestService.addCategoryToSet(id, secondId, categoryInput('Dropped'))

    await ContestService.removeDimension(id, secondId)

    expect((await getSet(id)).dimensions.map(d => d.id)).toEqual([firstId])
    expect(await namesIn(id)).toEqual([
      ['Kept'],
    ])

    await expect(ContestService.removeDimension(id, firstId)).rejects.toThrow(/last dimension/)
    expect(await namesIn(id)).toEqual([
      ['Kept'],
    ])
  })
})

describe('categories of a set', () => {
  it('adds categories at the end of their dimension under trimmed names', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()

    const a = await ContestService.addCategoryToSet(id, firstId, categoryInput(' A ', { description: 'First', multiplier: 2 }))
    await ContestService.addCategoryToSet(id, secondId, categoryInput('B'))
    await ContestService.addCategoryToSet(id, firstId, categoryInput('C'))

    expect(await namesIn(id)).toEqual([
      ['A', 'C'],
      ['B'],
    ])
    expect((await getSet(id)).dimensions[0].categories[0]).toEqual({
      ...categoryInput(' A '),
      id: a,
      displayName: 'A',
      description: 'First',
      multiplier: 2,
    })
    await expect(ContestService.addCategoryToSet(id, crypto.randomUUID(), categoryInput('D')))
      .rejects
      .toThrow(/does not exist/)
  })

  it.each([
    [
      'a name used in the same dimension',
      categoryInput(' A '),
      /"A" already exists/,
    ],
    [
      'a name used in another dimension',
      categoryInput('B'),
      /"B" already exists/,
    ],
    [
      'an empty name',
      categoryInput('  '),
      /required/,
    ],
    [
      'a zero multiplier',
      categoryInput('New', { multiplier: 0 }),
      /positive/,
    ],
    [
      'a multiplier that is not a number',
      categoryInput('New', { multiplier: Number.NaN }),
      /positive/,
    ],
  ])('rejects %s when adding and when editing', async (_, input, message) => {
    const { id, firstId, secondId } = await addTwoDimensions()
    await ContestService.addCategoryToSet(id, firstId, categoryInput('A'))
    await ContestService.addCategoryToSet(id, secondId, categoryInput('B'))
    const edited = await ContestService.addCategoryToSet(id, firstId, categoryInput('C'))
    const before = await getSet(id)

    await expect(ContestService.addCategoryToSet(id, firstId, input)).rejects.toThrow(message)
    await expect(ContestService.updateCategoryInSet(id, edited, input)).rejects.toThrow(message)

    expect(await getSet(id)).toEqual(before)
  })

  it('replaces an edited category in place, clearing what the edit left out', async () => {
    const { id, firstId } = await addTwoDimensions()
    const a = await ContestService.addCategoryToSet(id, firstId, categoryInput('A', { description: 'Old' }))
    await ContestService.addCategoryToSet(id, firstId, categoryInput('B'))

    // Keeping its own name is not a collision with itself.
    await ContestService.updateCategoryInSet(id, a, categoryInput('A', { multiplier: 3 }))

    const [edited, other] = (await getSet(id)).dimensions[0].categories
    expect(edited).toEqual({
      ...categoryInput('A', { multiplier: 3 }),
      id: a,
    })
    expect(other.displayName).toBe('B')

    await expect(ContestService.updateCategoryInSet(id, crypto.randomUUID(), categoryInput('X')))
      .rejects
      .toThrow(/does not exist/)
  })

  it('keeps the same name in two sets apart, each with its own multiplier', async () => {
    const [first, second] = [await ContestService.addCategorySet('First'), await ContestService.addCategorySet('Second')]
    const dimensionOf = async (id: string) => (await getSet(id)).dimensions[0].id
    const inFirst = await ContestService.addCategoryToSet(first, await dimensionOf(first), categoryInput('Easy', { multiplier: 0.5 }))
    await ContestService.addCategoryToSet(second, await dimensionOf(second), categoryInput('Easy', { multiplier: 2 }))

    await ContestService.updateCategoryInSet(first, inFirst, categoryInput('Easy', { multiplier: 0.8 }))

    expect((await getSet(first)).dimensions[0].categories[0].multiplier).toBe(0.8)
    expect((await getSet(second)).dimensions[0].categories[0].multiplier).toBe(2)
  })

  it('keeps both of two categories added at once, but only one of two sharing a name', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()

    await Promise.all([
      ContestService.addCategoryToSet(id, firstId, categoryInput('A')),
      ContestService.addCategoryToSet(id, secondId, categoryInput('B')),
    ])
    expect(await namesIn(id)).toEqual([
      ['A'],
      ['B'],
    ])

    const outcomes = await Promise.allSettled([
      ContestService.addCategoryToSet(id, firstId, categoryInput('C')),
      ContestService.addCategoryToSet(id, secondId, categoryInput('C')),
    ])
    expect(outcomes.map(outcome => outcome.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect((await namesIn(id)).flat().filter(name => name === 'C')).toHaveLength(1)
  })

  it('removes only the given category', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    const a = await ContestService.addCategoryToSet(id, firstId, categoryInput('A'))
    await ContestService.addCategoryToSet(id, firstId, categoryInput('B'))
    await ContestService.addCategoryToSet(id, secondId, categoryInput('C'))

    await ContestService.removeCategoryFromSet(id, a)

    expect(await namesIn(id)).toEqual([
      ['B'],
      ['C'],
    ])
  })

  it('moves a category only within its own dimension', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    const a = await ContestService.addCategoryToSet(id, firstId, categoryInput('A'))
    const b = await ContestService.addCategoryToSet(id, firstId, categoryInput('B'))
    const c = await ContestService.addCategoryToSet(id, secondId, categoryInput('C'))

    await ContestService.moveCategoryInSet(id, b, 'up')
    const moved = [
      ['B', 'A'],
      ['C'],
    ]
    expect(await namesIn(id)).toEqual(moved)

    // Last in its dimension, even though another dimension follows — nothing to swap with.
    await ContestService.moveCategoryInSet(id, a, 'down')
    // First in its dimension, even though another dimension precedes it.
    await ContestService.moveCategoryInSet(id, c, 'up')
    expect(await namesIn(id)).toEqual(moved)

    await ContestService.moveCategoryInSet(id, b, 'down')
    expect(await namesIn(id)).toEqual([
      ['A', 'B'],
      ['C'],
    ])
  })
})

describe('importCategorySets', () => {
  /** The stored set without the ids an import hands out anew. */
  async function contentOf(id: string) {
    const { dimensions, ...rest } = await getSet(id)
    return {
      ...rest,
      dimensions: dimensions.map(({ id: _, categories, ...dimension }) => ({
        ...dimension,
        categories: categories.map(({ id: _, ...category }) => category),
      })),
    }
  }

  async function addFullSet() {
    const { id, firstId, secondId } = await addTwoDimensions()
    await ContestService.updateCategorySet(id, { basePoints: 50 })
    await ContestService.updateDimension(id, secondId, { optional: true, skipMultiplier: 1.3 })
    await ContestService.addCategoryToSet(id, firstId, categoryInput('Series', { description: 'TV', multiplier: 0.8 }))
    await ContestService.addCategoryToSet(id, firstId, categoryInput('Action'))
    await ContestService.addCategoryToSet(id, secondId, categoryInput('Hard', { multiplier: 2 }))
    await ContestService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
    ])
    await ContestService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
    ])
    return { id, secondId }
  }

  it('restores an exported set whole, over a changed one and into an empty database', async () => {
    const { id, secondId } = await addFullSet()
    const before = await contentOf(id)
    const { rows, errors } = parseCategorySetsJSON(serializeCategorySetsJSON(await ContestService.getAllCategorySets()))
    expect(errors).toEqual([])

    await ContestService.removeDimension(id, secondId)
    await ContestService.updateCategorySet(id, { basePoints: 10 })
    await ContestService.setCategorySetValueLimitations(id, [
      { name: 'album', selfLimit: 1 },
    ])
    await ContestService.setCategorySetMinDistances(id, [])

    // The same id and `createdAt` come out of `contentOf`, so this covers them too.
    expect(await ContestService.importCategorySets(rows)).toEqual({ created: 0, updated: 1 })
    expect(await contentOf(id)).toEqual(before)

    await ContestService.deleteCategorySet(id)
    expect(await ContestService.importCategorySets(rows)).toEqual({ created: 1, updated: 0 })
    const [recreated] = await ContestService.getAllCategorySets()
    expect(await contentOf(recreated.id)).toEqual({
      ...before,
      id: recreated.id,
      createdAt: recreated.createdAt,
    })
  })

  it('replaces a set of the same name instead of merging into it', async () => {
    const { id } = await addFullSet()
    const otherId = await ContestService.addCategorySet('Other')
    const other = await getSet(otherId)

    await ContestService.importCategorySets([
      fileSet('Konkurs'),
    ])

    expect(await contentOf(id)).toMatchObject(fileSet('Konkurs'))
    expect(await getSet(otherId)).toEqual(other)
  })

  it('leaves the stored set untouched when its entry in the file is broken', async () => {
    const { id } = await addFullSet()
    const before = await getSet(id)
    const file = JSON.parse(serializeCategorySetsJSON([before])) as Array<{ dimensions: Array<{ categories: unknown[] }> }>
    file[0].dimensions[1].categories.push({ displayName: 'Broken' })

    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      ...file,
      fileSet('Fresh'),
    ]))
    expect(errors.map(e => e.index)).toEqual([0])

    expect(await ContestService.importCategorySets(rows)).toEqual({ created: 1, updated: 0 })
    expect(await getSet(id)).toEqual(before)
  })

  it('imports nothing when writing one of the sets fails', async () => {
    const put = vi.spyOn(db.categorySets, 'put')
      .mockImplementationOnce(item => db.categorySets.add(item))
      .mockImplementationOnce(() => {
        throw new Error('Disk full')
      })

    await expect(ContestService.importCategorySets([
      fileSet('First'),
      fileSet('Second'),
    ])).rejects.toThrow('Disk full')
    put.mockRestore()

    expect(await db.categorySets.count()).toBe(0)
  })
})
