import type { Contest } from '@/db/schemas'
import type { ParsedContest } from '@/lib/contestJson'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { parseContestsJSON, serializeContestsJSON } from '@/lib/contestJson'
import { ContestService } from '../.'

type CategoryInput = ContestService.CategoryInput

beforeEach(async () => {
  await db.contests.clear()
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

function fileContest(name: string, overrides: Partial<ParsedContest> = {}): ParsedContest {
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

async function getContest(id: string) {
  return (await db.contests.get(id))!
}

/** Category names per dimension, in display order. */
async function namesIn(contestId: string): Promise<string[][]> {
  return (await getContest(contestId)).dimensions.map(d => d.categories.map(c => c.displayName))
}

/** A contest with two dimensions; returns their ids. */
async function addTwoDimensions() {
  const id = await ContestService.addContest('Konkurs')
  const firstId = (await getContest(id)).dimensions[0].id
  const secondId = await ContestService.addDimension(id, 'Difficulty')
  return { id, firstId, secondId }
}

/** The stored contest without the ids an import or a duplicate hands out anew. */
async function contentOf(id: string) {
  const { dimensions, ...rest } = await getContest(id)
  return {
    ...rest,
    dimensions: dimensions.map(({ id: _, categories, ...dimension }) => ({
      ...dimension,
      categories: categories.map(({ id: _, ...category }) => category),
    })),
  }
}

async function addFullContest() {
  const { id, firstId, secondId } = await addTwoDimensions()
  await ContestService.updateContest(id, { basePoints: 50 })
  await ContestService.updateDimension(id, secondId, { optional: true, skipMultiplier: 1.3 })
  await ContestService.addCategory(id, firstId, categoryInput('Series', { description: 'TV', multiplier: 0.8 }))
  await ContestService.addCategory(id, firstId, categoryInput('Action'))
  await ContestService.addCategory(id, secondId, categoryInput('Hard', { multiplier: 2 }))
  await ContestService.setContestValueLimitations(id, [
    { name: 'work', selfLimit: 3 },
  ])
  await ContestService.setContestMinDistances(id, [
    { name: 'work', distance: 5 },
  ])
  await ContestService.updateContestSettings(id, {
    maxRounds: 12,
    randomStartRange: [20, 50],
  })
  return { id, secondId }
}

describe('contest names', () => {
  it('trims the name of a new and of a renamed contest', async () => {
    const id = await ContestService.addContest('  Konkurs ')
    expect((await getContest(id)).name).toBe('Konkurs')

    await ContestService.updateContest(id, { name: ' Finał ' })
    expect((await getContest(id)).name).toBe('Finał')
  })

  it('rejects an empty name and one another contest holds', async () => {
    await ContestService.addContest('Taken')
    const id = await ContestService.addContest('Konkurs')

    for (const [name, message] of [
      ['  ', /required/],
      [' Taken ', /"Taken" already exists/],
    ] as const) {
      await expect(ContestService.addContest(name)).rejects.toThrow(message)
      await expect(ContestService.updateContest(id, { name })).rejects.toThrow(message)
    }
    // Keeping its own name is not a collision with itself.
    await ContestService.updateContest(id, { name: 'Konkurs' })

    expect((await ContestService.getAllContests()).map(contest => contest.name)).toEqual(['Konkurs', 'Taken'])
  })
})

describe('setContestValueLimitations', () => {
  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await ContestService.addContest('Konkurs')

    await expect(ContestService.setContestValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'work', selfLimit: 1 },
    ])).rejects.toThrow(/work/)

    expect((await getContest(id)).valueLimitations).toEqual([])
  })

  it('rejects a duplicate pair limit name inside one entry and leaves the stored row unchanged', async () => {
    const id = await ContestService.addContest('Konkurs')

    await expect(ContestService.setContestValueLimitations(id, [
      {
        name: 'work',
        selfLimit: 3,
        otherValuesLimit: [
          { name: 'grouping', limit: 1 },
          { name: 'grouping', limit: 2 },
        ],
      },
    ])).rejects.toThrow(/grouping/)

    expect((await getContest(id)).valueLimitations).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await ContestService.addContest('Konkurs')

    await ContestService.setContestValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'album', selfLimit: 2 },
      { name: 'grouping', selfLimit: 1 },
    ])

    expect((await getContest(id)).valueLimitations.map(l => l.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('setContestMinDistances', () => {
  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await ContestService.addContest('Konkurs')

    await expect(ContestService.setContestMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'work', distance: 2 },
    ])).rejects.toThrow(/work/)

    expect((await getContest(id)).minDistances).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await ContestService.addContest('Konkurs')

    await ContestService.setContestMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'album', distance: 2 },
      { name: 'grouping', distance: 4 },
    ])

    expect((await getContest(id)).minDistances.map(d => d.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('updateContestSettings', () => {
  it('starts without settings and stores only what differs from the defaults', async () => {
    const id = await ContestService.addContest('Konkurs')
    expect(await getContest(id)).not.toHaveProperty('settings')

    await ContestService.updateContestSettings(id, { trackDuration: 15, partialPoints: 2 })
    await ContestService.updateContestSettings(id, { maxRounds: 10, trackDuration: undefined })

    expect((await getContest(id)).settings).toStrictEqual({ trackDuration: 15, maxRounds: 10 })
  })

  it('stops storing a setting put back to its default, and the last one with `settings` itself', async () => {
    const id = await ContestService.addContest('Konkurs')
    await ContestService.updateContestSettings(id, {
      maxRounds: 10,
      randomStartRange: [0, 50],
    })

    await ContestService.updateContestSettings(id, {
      randomStartRange: [10, 90],
    })
    expect((await getContest(id)).settings).toStrictEqual({ maxRounds: 10 })

    await ContestService.updateContestSettings(id, { maxRounds: null })
    expect(await getContest(id)).not.toHaveProperty('settings')
  })

  it('keeps both of two changes made at once', async () => {
    const id = await ContestService.addContest('Konkurs')

    await Promise.all([
      ContestService.updateContestSettings(id, { trackDuration: 15 }),
      ContestService.updateContestSettings(id, { partialPoints: 5 }),
    ])

    expect((await getContest(id)).settings).toStrictEqual({ trackDuration: 15, partialPoints: 5 })
  })

  it('rejects a value out of range or an unknown contest and changes nothing', async () => {
    const { id } = await addFullContest()
    const before = await getContest(id)

    await expect(ContestService.updateContestSettings(id, { partialPoints: 5, trackDuration: 31 })).rejects.toThrow(/^trackDuration: /)
    await expect(ContestService.updateContestSettings(id, { maxRounds: Number.NaN })).rejects.toThrow(/^maxRounds: /)
    await expect(ContestService.updateContestSettings(crypto.randomUUID(), { trackDuration: 15 })).rejects.toThrow(/does not exist/)

    expect(await getContest(id)).toEqual(before)
  })
})

describe('contest dimensions', () => {
  it('creates a contest with one dimension and 10 base points', async () => {
    const id = await ContestService.addContest('Konkurs')

    const stored = await getContest(id)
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
    const id = await ContestService.addContest('Konkurs')

    await ContestService.updateContest(id, { basePoints: 50 })
    expect((await getContest(id)).basePoints).toBe(50)

    await expect(ContestService.updateContest(id, { basePoints: 0 })).rejects.toThrow(/positive/)
    await expect(ContestService.updateContest(id, { basePoints: Number.NaN })).rejects.toThrow(/positive/)
    expect((await getContest(id)).basePoints).toBe(50)
  })

  it('adds and renames dimensions, rejecting empty and duplicate names', async () => {
    const id = await ContestService.addContest('Konkurs')

    const difficultyId = await ContestService.addDimension(id, '  Difficulty  ')
    const stored = await getContest(id)
    expect(stored.dimensions.map(d => d.name)).toEqual(['Categories', 'Difficulty'])
    expect(stored.dimensions[1].id).toBe(difficultyId)

    await expect(ContestService.addDimension(id, ' ')).rejects.toThrow(/required/)
    await expect(ContestService.addDimension(id, 'Difficulty')).rejects.toThrow(/Difficulty/)

    await ContestService.updateDimension(id, stored.dimensions[0].id, { name: 'Genre' })
    await expect(ContestService.updateDimension(id, difficultyId, { name: 'Genre' })).rejects.toThrow(/Genre/)
    // Renaming a dimension to its own name is not a collision with itself.
    await ContestService.updateDimension(id, difficultyId, { name: 'Difficulty' })

    expect((await getContest(id)).dimensions.map(d => d.name)).toEqual(['Genre', 'Difficulty'])
  })

  it('updates optionality and the skip multiplier, keeping the categories', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    await ContestService.addCategory(id, secondId, categoryInput('Easy'))

    await ContestService.updateDimension(id, secondId, { optional: true, skipMultiplier: 1.3 })
    // A patch touches only the fields it names — a rename keeps the optionality set above.
    await ContestService.updateDimension(id, secondId, { name: 'Hard?' })

    await expect(ContestService.updateDimension(id, secondId, { skipMultiplier: 0 })).rejects.toThrow(/positive/)
    await expect(ContestService.updateDimension(id, secondId, { skipMultiplier: Number.NaN })).rejects.toThrow(/positive/)
    await expect(ContestService.updateDimension(id, crypto.randomUUID(), { optional: true })).rejects.toThrow(/does not exist/)

    expect((await getContest(id)).dimensions).toEqual([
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
    await ContestService.addCategory(id, firstId, categoryInput('Kept'))
    await ContestService.addCategory(id, secondId, categoryInput('Dropped'))

    await ContestService.removeDimension(id, secondId)

    expect((await getContest(id)).dimensions.map(d => d.id)).toEqual([firstId])
    expect(await namesIn(id)).toEqual([
      ['Kept'],
    ])

    await expect(ContestService.removeDimension(id, firstId)).rejects.toThrow(/last dimension/)
    expect(await namesIn(id)).toEqual([
      ['Kept'],
    ])
  })
})

describe('categories of a contest', () => {
  it('adds categories at the end of their dimension under trimmed names', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()

    const a = await ContestService.addCategory(id, firstId, categoryInput(' A ', { description: 'First', multiplier: 2 }))
    await ContestService.addCategory(id, secondId, categoryInput('B'))
    await ContestService.addCategory(id, firstId, categoryInput('C'))

    expect(await namesIn(id)).toEqual([
      ['A', 'C'],
      ['B'],
    ])
    expect((await getContest(id)).dimensions[0].categories[0]).toEqual({
      ...categoryInput(' A '),
      id: a,
      displayName: 'A',
      description: 'First',
      multiplier: 2,
    })
    await expect(ContestService.addCategory(id, crypto.randomUUID(), categoryInput('D')))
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
    await ContestService.addCategory(id, firstId, categoryInput('A'))
    await ContestService.addCategory(id, secondId, categoryInput('B'))
    const edited = await ContestService.addCategory(id, firstId, categoryInput('C'))
    const before = await getContest(id)

    await expect(ContestService.addCategory(id, firstId, input)).rejects.toThrow(message)
    await expect(ContestService.updateCategory(id, edited, firstId, input)).rejects.toThrow(message)

    expect(await getContest(id)).toEqual(before)
  })

  it('replaces an edited category in place, clearing what the edit left out', async () => {
    const { id, firstId } = await addTwoDimensions()
    const a = await ContestService.addCategory(id, firstId, categoryInput('A', { description: 'Old' }))
    await ContestService.addCategory(id, firstId, categoryInput('B'))

    // Keeping its own name is not a collision with itself.
    await ContestService.updateCategory(id, a, firstId, categoryInput('A', { multiplier: 3 }))

    const [edited, other] = (await getContest(id)).dimensions[0].categories
    expect(edited).toEqual({
      ...categoryInput('A', { multiplier: 3 }),
      id: a,
    })
    expect(other.displayName).toBe('B')

    await expect(ContestService.updateCategory(id, crypto.randomUUID(), firstId, categoryInput('X')))
      .rejects
      .toThrow(/does not exist/)
  })

  it('keeps the same name in two contests apart, each with its own multiplier', async () => {
    const [first, second] = [await ContestService.addContest('First'), await ContestService.addContest('Second')]
    const dimensionOf = async (id: string) => (await getContest(id)).dimensions[0].id
    const inFirst = await ContestService.addCategory(first, await dimensionOf(first), categoryInput('Easy', { multiplier: 0.5 }))
    await ContestService.addCategory(second, await dimensionOf(second), categoryInput('Easy', { multiplier: 2 }))

    await ContestService.updateCategory(first, inFirst, await dimensionOf(first), categoryInput('Easy', { multiplier: 0.8 }))

    expect((await getContest(first)).dimensions[0].categories[0].multiplier).toBe(0.8)
    expect((await getContest(second)).dimensions[0].categories[0].multiplier).toBe(2)
  })

  it('keeps both of two categories added at once, but only one of two sharing a name', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()

    await Promise.all([
      ContestService.addCategory(id, firstId, categoryInput('A')),
      ContestService.addCategory(id, secondId, categoryInput('B')),
    ])
    expect(await namesIn(id)).toEqual([
      ['A'],
      ['B'],
    ])

    const outcomes = await Promise.allSettled([
      ContestService.addCategory(id, firstId, categoryInput('C')),
      ContestService.addCategory(id, secondId, categoryInput('C')),
    ])
    expect(outcomes.map(outcome => outcome.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect((await namesIn(id)).flat().filter(name => name === 'C')).toHaveLength(1)
  })

  it('removes only the given category', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    const a = await ContestService.addCategory(id, firstId, categoryInput('A'))
    await ContestService.addCategory(id, firstId, categoryInput('B'))
    await ContestService.addCategory(id, secondId, categoryInput('C'))

    await ContestService.removeCategory(id, a)

    expect(await namesIn(id)).toEqual([
      ['B'],
      ['C'],
    ])
  })

  it('moves an edited category to the end of another dimension along with its new content', async () => {
    const { id, firstId, secondId } = await addTwoDimensions()
    const a = await ContestService.addCategory(id, firstId, categoryInput('A'))
    await ContestService.addCategory(id, firstId, categoryInput('B'))
    await ContestService.addCategory(id, secondId, categoryInput('C'))
    const before = await getContest(id)

    // Neither half of the save goes through without the other.
    await expect(ContestService.updateCategory(id, a, secondId, categoryInput('C'))).rejects.toThrow(/"C" already exists/)
    await expect(ContestService.updateCategory(id, a, crypto.randomUUID(), categoryInput('New'))).rejects.toThrow(/does not exist/)
    expect(await getContest(id)).toEqual(before)

    await ContestService.updateCategory(id, a, secondId, categoryInput('A2', { multiplier: 3 }))

    expect(await namesIn(id)).toEqual([
      ['B'],
      ['C', 'A2'],
    ])
    expect((await getContest(id)).dimensions[1].categories[1]).toEqual({
      ...categoryInput('A2', { multiplier: 3 }),
      id: a,
    })
  })
})

describe('moveCategory', () => {
  /** `A B C` in the first dimension, `X Y` in the second. */
  async function addCategories() {
    const { id, firstId, secondId } = await addTwoDimensions()
    const ids: Record<string, string> = {}
    for (const name of ['A', 'B', 'C'])
      ids[name] = await ContestService.addCategory(id, firstId, categoryInput(name))
    for (const name of ['X', 'Y'])
      ids[name] = await ContestService.addCategory(id, secondId, categoryInput(name))
    return {
      id,
      dimensionIds: [firstId, secondId],
      ids,
    }
  }

  // `index` counts the target dimension without the moved category.
  it.each([
    ['A', 0, 1, 'BAC', 'XY'],
    ['A', 0, 2, 'BCA', 'XY'],
    ['C', 0, 0, 'CAB', 'XY'],
    ['B', 0, 1, 'ABC', 'XY'],
    ['A', 0, 99, 'BCA', 'XY'],
    ['C', 0, -1, 'CAB', 'XY'],
    ['A', 1, 0, 'BC', 'AXY'],
    ['A', 1, 1, 'BC', 'XAY'],
    ['A', 1, 2, 'BC', 'XYA'],
    ['A', 1, 99, 'BC', 'XYA'],
    ['Y', 0, -5, 'YABC', 'X'],
  ])('moves %s to dimension %i at %i', async (name, dimension, index, first, second) => {
    const { id, dimensionIds, ids } = await addCategories()

    await ContestService.moveCategory(id, ids[name], dimensionIds[dimension], index)

    expect((await namesIn(id)).map(names => names.join(''))).toEqual([first, second])
    const moved = (await getContest(id)).dimensions[dimension].categories.find(c => c.displayName === name)
    expect(moved).toEqual({
      ...categoryInput(name),
      id: ids[name],
    })
  })

  it('moves into an empty dimension', async () => {
    const { id, ids } = await addCategories()
    const emptyId = await ContestService.addDimension(id, 'Empty')

    await ContestService.moveCategory(id, ids.B, emptyId, 0)

    expect(await namesIn(id)).toEqual([
      ['A', 'C'],
      ['X', 'Y'],
      ['B'],
    ])
  })

  it('rejects an unknown contest, category or dimension and changes nothing', async () => {
    const { id, dimensionIds, ids } = await addCategories()
    const before = await getContest(id)
    const unknown = crypto.randomUUID()

    await expect(ContestService.moveCategory(unknown, ids.A, dimensionIds[0], 0)).rejects.toThrow(`Contest ${unknown} does not exist`)
    await expect(ContestService.moveCategory(id, unknown, dimensionIds[0], 0)).rejects.toThrow(`Category ${unknown} does not exist`)
    await expect(ContestService.moveCategory(id, ids.A, unknown, 0)).rejects.toThrow(`Dimension ${unknown} does not exist`)

    expect(await getContest(id)).toEqual(before)
  })
})

describe('copyCategories', () => {
  /** `Konkurs` with full content as the source, and `Target` already holding `Own`. */
  async function addSourceAndTarget() {
    const { id: sourceId } = await addFullContest()
    const targetId = await ContestService.addContest('Target')
    const dimensionId = (await getContest(targetId)).dimensions[0].id
    await ContestService.addCategory(targetId, dimensionId, categoryInput('Own'))
    const [[series, action], [hard]] = (await getContest(sourceId)).dimensions.map(d => d.categories)
    return {
      sourceId,
      targetId,
      dimensionId,
      series,
      action,
      hard,
    }
  }

  it('appends copies with new ids in the order of the source', async () => {
    const { sourceId, targetId, dimensionId, series, action, hard } = await addSourceAndTarget()

    await ContestService.copyCategories(targetId, dimensionId, sourceId, [hard.id, action.id, series.id])

    const [own, ...copies] = (await getContest(targetId)).dimensions[0].categories
    expect(own.displayName).toBe('Own')
    expect(copies).toEqual([series, action, hard].map(category => ({
      ...category,
      id: expect.any(String),
    })))
    const ids = [series, action, hard, ...copies].map(category => category.id)
    expect(new Set(ids).size).toBe(6)
  })

  it('keeps the original and the copy apart', async () => {
    const { sourceId, targetId, dimensionId, series } = await addSourceAndTarget()
    const source = await getContest(sourceId)

    await ContestService.copyCategories(targetId, dimensionId, sourceId, [series.id])
    const copy = (await getContest(targetId)).dimensions[0].categories[1]
    await ContestService.updateCategory(targetId, copy.id, dimensionId, categoryInput('Changed', { multiplier: 9 }))
    expect(await getContest(sourceId)).toEqual(source)

    const target = await getContest(targetId)
    await ContestService.removeCategory(sourceId, series.id)
    expect(await getContest(targetId)).toEqual(target)
  })

  it('copies nothing when one of the names is already used in any dimension of the target', async () => {
    const { sourceId, targetId, dimensionId, series, action } = await addSourceAndTarget()
    const otherId = await ContestService.addDimension(targetId, 'Other')
    await ContestService.addCategory(targetId, otherId, categoryInput('Action'))
    const before = await getContest(targetId)

    await expect(ContestService.copyCategories(targetId, dimensionId, sourceId, [series.id, action.id]))
      .rejects
      .toThrow('Category "Action" already exists in contest "Target"')

    expect(await getContest(targetId)).toEqual(before)
  })

  it('rejects an unknown contest, dimension or category and copies nothing', async () => {
    const { sourceId, targetId, dimensionId, series } = await addSourceAndTarget()
    const before = await getContest(targetId)
    const unknown = crypto.randomUUID()

    await expect(ContestService.copyCategories(unknown, dimensionId, sourceId, [series.id])).rejects.toThrow(`Contest ${unknown} does not exist`)
    await expect(ContestService.copyCategories(targetId, dimensionId, unknown, [series.id])).rejects.toThrow(`Contest ${unknown} does not exist`)
    await expect(ContestService.copyCategories(targetId, unknown, sourceId, [series.id])).rejects.toThrow(`Dimension ${unknown} does not exist`)
    await expect(ContestService.copyCategories(targetId, dimensionId, sourceId, [series.id, unknown])).rejects.toThrow(`Category ${unknown} does not exist`)

    expect(await getContest(targetId)).toEqual(before)
  })
})

describe('duplicateContest', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function idsOf(contest: Contest): string[] {
    return [
      contest.id,
      ...contest.dimensions.flatMap(d => [
        d.id,
        ...d.categories.map(c => c.id),
      ]),
    ]
  }

  it('copies everything under new ids and a new creation time', async () => {
    const { id } = await addFullContest()
    const original = await getContest(id)
    vi.spyOn(Date, 'now').mockReturnValue(original.createdAt + 1000)

    const copyId = await ContestService.duplicateContest(id)

    expect(await contentOf(copyId)).toEqual({
      ...await contentOf(id),
      id: copyId,
      name: 'Konkurs (copy)',
      createdAt: original.createdAt + 1000,
    })
    const ids = [
      ...idsOf(original),
      ...idsOf(await getContest(copyId)),
    ]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('keeps the original and the duplicate apart', async () => {
    const { id } = await addFullContest()
    const original = await getContest(id)
    const copyId = await ContestService.duplicateContest(id)

    const [first, second] = (await getContest(copyId)).dimensions
    await ContestService.updateCategory(copyId, first.categories[0].id, first.id, categoryInput('Changed'))
    await ContestService.removeDimension(copyId, second.id)
    await ContestService.updateContest(copyId, { basePoints: 1 })
    await ContestService.setContestValueLimitations(copyId, [])
    await ContestService.setContestMinDistances(copyId, [])
    await ContestService.updateContestSettings(copyId, {
      maxRounds: null,
      randomStartRange: [0, 5],
    })
    expect(await getContest(id)).toEqual(original)

    const copy = await getContest(copyId)
    await ContestService.deleteContest(id)
    expect(await getContest(copyId)).toEqual(copy)
  })

  it('takes the first free copy name', async () => {
    const id = await ContestService.addContest('Konkurs')
    await ContestService.duplicateContest(id)
    const second = await ContestService.duplicateContest(id)
    await ContestService.duplicateContest(id)
    const names = async () => (await ContestService.getAllContests()).map(contest => contest.name)
    expect(await names()).toEqual([
      'Konkurs',
      'Konkurs (copy 2)',
      'Konkurs (copy 3)',
      'Konkurs (copy)',
    ])

    await ContestService.deleteContest(second)
    expect((await getContest(await ContestService.duplicateContest(id))).name).toBe('Konkurs (copy 2)')
  })

  it('rejects an unknown contest', async () => {
    await expect(ContestService.duplicateContest(crypto.randomUUID())).rejects.toThrow(/does not exist/)
    expect(await db.contests.count()).toBe(0)
  })
})

describe('importContests', () => {
  it('restores an exported contest whole, over a changed one and into an empty database', async () => {
    const { id, secondId } = await addFullContest()
    const before = await contentOf(id)
    const { rows, errors } = parseContestsJSON(serializeContestsJSON(await ContestService.getAllContests()))
    expect(errors).toEqual([])

    await ContestService.removeDimension(id, secondId)
    await ContestService.updateContest(id, { basePoints: 10 })
    await ContestService.setContestValueLimitations(id, [
      { name: 'album', selfLimit: 1 },
    ])
    await ContestService.setContestMinDistances(id, [])
    await ContestService.updateContestSettings(id, { maxRounds: 3, trackDuration: 5 })

    // The same id and `createdAt` come out of `contentOf`, so this covers them too.
    expect(await ContestService.importContests(rows)).toEqual({ created: 0, updated: 1 })
    expect(await contentOf(id)).toEqual(before)

    await ContestService.deleteContest(id)
    expect(await ContestService.importContests(rows)).toEqual({ created: 1, updated: 0 })
    const [recreated] = await ContestService.getAllContests()
    expect(await contentOf(recreated.id)).toEqual({
      ...before,
      id: recreated.id,
      createdAt: recreated.createdAt,
    })
  })

  it('replaces a contest of the same name instead of merging into it', async () => {
    const { id } = await addFullContest()
    const otherId = await ContestService.addContest('Other')
    const other = await getContest(otherId)

    await ContestService.importContests([
      fileContest('Konkurs'),
    ])

    expect(await contentOf(id)).toMatchObject(fileContest('Konkurs'))
    expect(await getContest(id)).not.toHaveProperty('settings')
    expect(await getContest(otherId)).toEqual(other)
  })

  it('leaves the stored contest untouched when its entry in the file is broken', async () => {
    const { id } = await addFullContest()
    const before = await getContest(id)
    const file = JSON.parse(serializeContestsJSON([before])) as Array<{ dimensions: Array<{ categories: unknown[] }> }>
    file[0].dimensions[1].categories.push({ displayName: 'Broken' })

    const { rows, errors } = parseContestsJSON(JSON.stringify([
      ...file,
      fileContest('Fresh'),
    ]))
    expect(errors.map(e => e.index)).toEqual([0])

    expect(await ContestService.importContests(rows)).toEqual({ created: 1, updated: 0 })
    expect(await getContest(id)).toEqual(before)
  })

  it('imports nothing when writing one of the contests fails', async () => {
    const put = vi.spyOn(db.contests, 'put')
      .mockImplementationOnce(item => db.contests.add(item))
      .mockImplementationOnce(() => {
        throw new Error('Disk full')
      })

    await expect(ContestService.importContests([
      fileContest('First'),
      fileContest('Second'),
    ])).rejects.toThrow('Disk full')
    put.mockRestore()

    expect(await db.contests.count()).toBe(0)
  })
})
