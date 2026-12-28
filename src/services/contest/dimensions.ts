import type { Contest } from '@/db/schemas'
import type { CategoryDimension } from '@/engine'
import type { ParsedContest } from '@/lib/contestJson'
import { changeContest } from './changes'

/** Name a contest gets for its only dimension until the user adds or renames dimensions. */
const DEFAULT_DIMENSION_NAME = 'Categories'

/** A dimension is mandatory until the user makes it optional, and then scores ×1 when skipped. */
export function newDimension(name: string = DEFAULT_DIMENSION_NAME): CategoryDimension {
  return {
    id: crypto.randomUUID(),
    name,
    optional: false,
    skipMultiplier: 1,
    categories: [],
  }
}

/** Gives every dimension and category an id of its own, for a contest built from another or a file. */
export function withNewIds(dimensions: ParsedContest['dimensions']): CategoryDimension[] {
  return dimensions.map(dimension => ({
    ...dimension,
    id: crypto.randomUUID(),
    categories: dimension.categories.map(category => ({
      ...category,
      id: crypto.randomUUID(),
    })),
  }))
}

export function assertDimension(contest: Contest, dimensionId: string): void {
  if (!contest.dimensions.some(d => d.id === dimensionId))
    throw new Error(`Dimension ${dimensionId} does not exist in contest "${contest.name}"`)
}

/** A dimension's name is its label in the picker, so two dimensions of one contest may not share it. */
function validDimensionName(contest: Contest, name: string, exceptDimensionId?: string): string {
  const trimmed = name.trim()
  if (!trimmed)
    throw new Error('Dimension name is required')
  if (contest.dimensions.some(d => d.name === trimmed && d.id !== exceptDimensionId))
    throw new Error(`Dimension "${trimmed}" already exists in contest "${contest.name}"`)
  return trimmed
}

export async function addDimension(contestId: string, name: string): Promise<string> {
  let id = ''
  await changeContest(contestId, (contest) => {
    const dimension = newDimension(validDimensionName(contest, name))
    id = dimension.id
    return {
      dimensions: [...contest.dimensions, dimension],
    }
  })
  return id
}

export type DimensionPatch = Partial<Pick<CategoryDimension, 'name' | 'optional' | 'skipMultiplier'>>

export async function updateDimension(contestId: string, dimensionId: string, patch: DimensionPatch): Promise<void> {
  if (patch.skipMultiplier !== undefined && !(Number.isFinite(patch.skipMultiplier) && patch.skipMultiplier > 0))
    throw new Error(`Random multiplier must be a positive number, got ${patch.skipMultiplier}`)

  await changeContest(contestId, (contest) => {
    assertDimension(contest, dimensionId)
    // Field by field rather than a spread: a key present with `undefined` must not erase a value.
    return {
      dimensions: contest.dimensions.map((d) => {
        if (d.id !== dimensionId)
          return d
        const updated = { ...d }
        if (patch.name !== undefined)
          updated.name = validDimensionName(contest, patch.name, dimensionId)
        if (patch.optional !== undefined)
          updated.optional = patch.optional
        if (patch.skipMultiplier !== undefined)
          updated.skipMultiplier = patch.skipMultiplier
        return updated
      }),
    }
  })
}

/** Deletes the dimension's categories with it. The last dimension cannot go — a contest always has one. */
export async function removeDimension(contestId: string, dimensionId: string): Promise<void> {
  await changeContest(contestId, (contest) => {
    assertDimension(contest, dimensionId)
    if (contest.dimensions.length === 1)
      throw new Error(`Cannot remove the last dimension of contest "${contest.name}"`)

    return {
      dimensions: contest.dimensions.filter(d => d.id !== dimensionId),
    }
  })
}
