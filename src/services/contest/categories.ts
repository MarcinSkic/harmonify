import type { Contest } from '@/db/schemas'
import type { Category, CategoryDimension } from '@/engine'
import { changeContest, findContestOrThrow } from './changes'
import { assertDimension } from './dimensions'

export type CategoryInput = Omit<Category, 'id'>

async function changeDimensions(contestId: string, change: (contest: Contest, stored: Contest[]) => CategoryDimension[]): Promise<void> {
  await changeContest(contestId, (contest, stored) => ({
    dimensions: change(contest, stored),
  }))
}

function findCategoryOrThrow(contest: Contest, categoryId: string): { category: Category, dimension: CategoryDimension } {
  for (const dimension of contest.dimensions) {
    const category = dimension.categories.find(c => c.id === categoryId)
    if (category)
      return { category, dimension }
  }
  throw new Error(`Category ${categoryId} does not exist in contest "${contest.name}"`)
}

/** The dimensions with the categories of one of them changed. */
function withCategories(dimensions: CategoryDimension[], dimensionId: string, change: (categories: Category[]) => Category[]): CategoryDimension[] {
  return dimensions.map(d => d.id === dimensionId
    ? {
        ...d,
        categories: change(d.categories),
      }
    : d)
}

function withoutCategory(dimensions: CategoryDimension[], categoryId: string): CategoryDimension[] {
  return dimensions.map(d => ({
    ...d,
    categories: d.categories.filter(c => c.id !== categoryId),
  }))
}

/**
 * A category's name is unique in the whole contest, not just in its dimension: a round is named after
 * its categories, and two sharing a name could not be told apart.
 */
function validCategory(contest: Contest, data: CategoryInput, exceptCategoryId?: string): CategoryInput {
  const displayName = data.displayName.trim()
  if (!displayName)
    throw new Error('Display name is required')
  if (contest.dimensions.some(d => d.categories.some(c => c.displayName === displayName && c.id !== exceptCategoryId)))
    throw new Error(`Category "${displayName}" already exists in contest "${contest.name}"`)
  if (!(Number.isFinite(data.multiplier) && data.multiplier > 0))
    throw new Error(`Multiplier must be a positive number, got ${data.multiplier}`)
  return { ...data, displayName }
}

export async function addCategory(contestId: string, dimensionId: string, data: CategoryInput): Promise<string> {
  const id = crypto.randomUUID()
  await changeDimensions(contestId, (contest) => {
    assertDimension(contest, dimensionId)
    return withCategories(contest.dimensions, dimensionId, categories => [
      ...categories,
      {
        ...validCategory(contest, data),
        id,
      },
    ])
  })
  return id
}

/**
 * Replaces the whole category, so leaving `description` out clears it. It keeps its position while
 * `dimensionId` is the dimension it is already in, and goes to the end of any other one.
 */
export async function updateCategory(contestId: string, categoryId: string, dimensionId: string, data: CategoryInput): Promise<void> {
  await changeDimensions(contestId, (contest) => {
    const { dimension } = findCategoryOrThrow(contest, categoryId)
    assertDimension(contest, dimensionId)
    const updated: Category = {
      ...validCategory(contest, data, categoryId),
      id: categoryId,
    }
    if (dimension.id === dimensionId) {
      return withCategories(contest.dimensions, dimensionId, categories =>
        categories.map(c => c.id === categoryId
          ? updated
          : c))
    }
    return withCategories(
      withoutCategory(contest.dimensions, categoryId),
      dimensionId,
      categories => [...categories, updated],
    )
  })
}

export async function removeCategory(contestId: string, categoryId: string): Promise<void> {
  await changeDimensions(contestId, contest => withoutCategory(contest.dimensions, categoryId))
}

/**
 * Moves a category within its dimension or to another one. `index` is the position in the target
 * dimension counted once the category has left its old place; out of range means the nearest end.
 */
export async function moveCategory(contestId: string, categoryId: string, dimensionId: string, index: number): Promise<void> {
  await changeDimensions(contestId, (contest) => {
    const { category } = findCategoryOrThrow(contest, categoryId)
    assertDimension(contest, dimensionId)
    return withCategories(
      withoutCategory(contest.dimensions, categoryId),
      dimensionId,
      (categories) => {
        // `slice` stops at the end by itself, but counts a negative index from there.
        const position = Math.max(0, index)
        return [
          ...categories.slice(0, position),
          category,
          ...categories.slice(position),
        ]
      },
    )
  })
}

/**
 * Appends independent copies of another contest's categories to a dimension, in the order the source
 * shows them. All or none: one name already used in the target contest refuses the whole copy.
 */
export async function copyCategories(contestId: string, dimensionId: string, sourceContestId: string, categoryIds: string[]): Promise<void> {
  await changeDimensions(contestId, (contest, stored) => {
    assertDimension(contest, dimensionId)
    const source = findContestOrThrow(stored, sourceContestId)
    for (const categoryId of categoryIds)
      findCategoryOrThrow(source, categoryId)

    const copies = source.dimensions
      .flatMap(d => d.categories)
      .filter(c => categoryIds.includes(c.id))
      .map(c => ({
        ...validCategory(contest, c),
        id: crypto.randomUUID(),
      }))
    return withCategories(contest.dimensions, dimensionId, categories => [
      ...categories,
      ...copies,
    ])
  })
}
