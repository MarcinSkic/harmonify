import type { Category, CategoryDimension, CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import type { ParsedCategorySet } from '@/lib/contestJson'
import { db } from '@/db'
import { findDuplicateLimitationName, findDuplicateMinDistanceName, findLimitationWithDuplicatePair } from '@/lib/contestJson'

/** Name a set gets for its only dimension until the user adds or renames dimensions. */
const DEFAULT_DIMENSION_NAME = 'Categories'
const DEFAULT_BASE_POINTS = 10

/** A dimension is mandatory until the user makes it optional, and then scores ×1 when skipped. */
function newDimension(name: string = DEFAULT_DIMENSION_NAME): CategoryDimension {
  return {
    id: crypto.randomUUID(),
    name,
    optional: false,
    skipMultiplier: 1,
    categories: [],
  }
}

/** An import replaces the set of the same name, so two sets sharing one would make it a guess. */
async function validSetName(name: string, exceptSetId?: string): Promise<string> {
  const trimmed = name.trim()
  if (!trimmed)
    throw new Error('Set name is required')
  const sameName = await db.categorySets.where('name').equals(trimmed).toArray()
  if (sameName.some(set => set.id !== exceptSetId))
    throw new Error(`Set "${trimmed}" already exists`)
  return trimmed
}

export async function addCategorySet(name: string): Promise<string> {
  const id = crypto.randomUUID()
  await db.transaction('rw', db.categorySets, async () => {
    await db.categorySets.add({
      id,
      name: await validSetName(name),
      dimensions: [
        newDimension(),
      ],
      basePoints: DEFAULT_BASE_POINTS,
      valueLimitations: [],
      minDistances: [],
      createdAt: Date.now(),
    })
  })
  return id
}

/**
 * `dimensions` is deliberately not writable here: dimensions and their categories only change
 * through the functions below, which keep names unique and the set never without a dimension.
 */
export async function updateCategorySet(id: string, data: Partial<Omit<CategorySet, 'id' | 'createdAt' | 'dimensions'>>): Promise<void> {
  if (data.basePoints !== undefined && !(Number.isFinite(data.basePoints) && data.basePoints > 0))
    throw new Error(`Base points must be a positive number, got ${data.basePoints}`)

  await db.transaction('rw', db.categorySets, async () => {
    await db.categorySets.update(id, data.name === undefined
      ? data
      : { ...data, name: await validSetName(data.name, id) })
  })
}

async function getSetOrThrow(setId: string): Promise<CategorySet> {
  const set = await db.categorySets.get(setId)
  if (!set)
    throw new Error(`Category set ${setId} does not exist`)
  return set
}

/** A dimension's name is its label in the picker, so two dimensions of one set may not share it. */
function validDimensionName(set: CategorySet, name: string, exceptDimensionId?: string): string {
  const trimmed = name.trim()
  if (!trimmed)
    throw new Error('Dimension name is required')
  if (set.dimensions.some(d => d.name === trimmed && d.id !== exceptDimensionId))
    throw new Error(`Dimension "${trimmed}" already exists in set "${set.name}"`)
  return trimmed
}

export async function addDimension(setId: string, name: string): Promise<string> {
  return db.transaction('rw', db.categorySets, async () => {
    const set = await getSetOrThrow(setId)
    const dimension = newDimension(validDimensionName(set, name))
    await db.categorySets.update(setId, {
      dimensions: [...set.dimensions, dimension],
    })
    return dimension.id
  })
}

export type DimensionPatch = Partial<Pick<CategoryDimension, 'name' | 'optional' | 'skipMultiplier'>>

export async function updateDimension(setId: string, dimensionId: string, patch: DimensionPatch): Promise<void> {
  if (patch.skipMultiplier !== undefined && !(Number.isFinite(patch.skipMultiplier) && patch.skipMultiplier > 0))
    throw new Error(`Random multiplier must be a positive number, got ${patch.skipMultiplier}`)

  await db.transaction('rw', db.categorySets, async () => {
    const set = await getSetOrThrow(setId)
    if (!set.dimensions.some(d => d.id === dimensionId))
      throw new Error(`Dimension ${dimensionId} does not exist in set "${set.name}"`)
    // Field by field rather than a spread: a key present with `undefined` must not erase a value.
    await db.categorySets.update(setId, {
      dimensions: set.dimensions.map((d) => {
        if (d.id !== dimensionId)
          return d
        const updated = { ...d }
        if (patch.name !== undefined)
          updated.name = validDimensionName(set, patch.name, dimensionId)
        if (patch.optional !== undefined)
          updated.optional = patch.optional
        if (patch.skipMultiplier !== undefined)
          updated.skipMultiplier = patch.skipMultiplier
        return updated
      }),
    })
  })
}

/** Deletes the dimension's categories with it. The last dimension cannot go — a set always has one. */
export async function removeDimension(setId: string, dimensionId: string): Promise<void> {
  await db.transaction('rw', db.categorySets, async () => {
    const set = await getSetOrThrow(setId)
    if (!set.dimensions.some(d => d.id === dimensionId))
      throw new Error(`Dimension ${dimensionId} does not exist in set "${set.name}"`)
    if (set.dimensions.length === 1)
      throw new Error(`Cannot remove the last dimension of set "${set.name}"`)

    await db.categorySets.update(setId, {
      dimensions: set.dimensions.filter(d => d.id !== dimensionId),
    })
  })
}

/**
 * Sorts by `name` before writing so the exported JSON is stable across saves. Rejects a duplicate
 * `name` with an error — the UI is expected to catch this earlier, but this is the last line of
 * defense before the array is trusted as one entry per field.
 */
export async function setCategorySetValueLimitations(setId: string, limitations: FieldLimitation[]): Promise<void> {
  const duplicateName = findDuplicateLimitationName(limitations)
  if (duplicateName)
    throw new Error(`Duplicate value limitation "${duplicateName}"`)

  const duplicatePair = findLimitationWithDuplicatePair(limitations)
  if (duplicatePair)
    throw new Error(`Duplicate pair limit "${duplicatePair.duplicate}" in value limitation "${duplicatePair.limitation.name}"`)

  const sorted = [...limitations].sort((a, b) => a.name.localeCompare(b.name))
  await db.categorySets.update(setId, { valueLimitations: sorted })
}

/**
 * Same contract as `setCategorySetValueLimitations`: sorted by `name` so the exported JSON is
 * stable across saves, and a repeated `name` is rejected rather than merged — the engine reads the
 * array as one entry per field (see `src/lib/minDistance.ts`).
 */
export async function setCategorySetMinDistances(setId: string, distances: FieldMinDistance[]): Promise<void> {
  const duplicateName = findDuplicateMinDistanceName(distances)
  if (duplicateName)
    throw new Error(`Duplicate minimum distance "${duplicateName}"`)

  const sorted = [...distances].sort((a, b) => a.name.localeCompare(b.name))
  await db.categorySets.update(setId, { minDistances: sorted })
}

export async function deleteCategorySet(id: string): Promise<void> {
  await db.categorySets.delete(id)
}

export async function getAllCategorySets(): Promise<CategorySet[]> {
  return db.categorySets.orderBy('name').toArray()
}

// Categories of a set

export type CategoryInput = Omit<Category, 'id'>

/** Rewrites the dimensions of a set in one transaction, so two edits cannot overwrite each other. */
async function changeDimensions(setId: string, change: (set: CategorySet) => CategoryDimension[]): Promise<void> {
  await db.transaction('rw', db.categorySets, async () => {
    await db.categorySets.update(setId, {
      dimensions: change(await getSetOrThrow(setId)),
    })
  })
}

/**
 * A category's name is unique in the whole set, not just in its dimension: a round is named after
 * its categories, and two sharing a name could not be told apart.
 */
function validCategory(set: CategorySet, data: CategoryInput, exceptCategoryId?: string): CategoryInput {
  const displayName = data.displayName.trim()
  if (!displayName)
    throw new Error('Display name is required')
  if (set.dimensions.some(d => d.categories.some(c => c.displayName === displayName && c.id !== exceptCategoryId)))
    throw new Error(`Category "${displayName}" already exists in set "${set.name}"`)
  if (!(Number.isFinite(data.multiplier) && data.multiplier > 0))
    throw new Error(`Multiplier must be a positive number, got ${data.multiplier}`)
  return { ...data, displayName }
}

export async function addCategoryToSet(setId: string, dimensionId: string, data: CategoryInput): Promise<string> {
  const id = crypto.randomUUID()
  await changeDimensions(setId, (set) => {
    if (!set.dimensions.some(d => d.id === dimensionId))
      throw new Error(`Dimension ${dimensionId} does not exist in set "${set.name}"`)
    const category: Category = {
      ...validCategory(set, data),
      id,
    }
    return set.dimensions.map(d => d.id === dimensionId
      ? {
          ...d,
          categories: [...d.categories, category],
        }
      : d)
  })
  return id
}

/** Replaces the whole category, so leaving `description` out clears it. */
export async function updateCategoryInSet(setId: string, categoryId: string, data: CategoryInput): Promise<void> {
  await changeDimensions(setId, (set) => {
    if (!set.dimensions.some(d => d.categories.some(c => c.id === categoryId)))
      throw new Error(`Category ${categoryId} does not exist in set "${set.name}"`)
    const category: Category = {
      ...validCategory(set, data, categoryId),
      id: categoryId,
    }
    return set.dimensions.map(d => ({
      ...d,
      categories: d.categories.map(c => c.id === categoryId
        ? category
        : c),
    }))
  })
}

export async function removeCategoryFromSet(setId: string, categoryId: string): Promise<void> {
  await changeDimensions(setId, set => set.dimensions.map(d => ({
    ...d,
    categories: d.categories.filter(c => c.id !== categoryId),
  })))
}

/** Moves within the category's own dimension only; a no-op at either end of it. */
export async function moveCategoryInSet(setId: string, categoryId: string, direction: 'up' | 'down'): Promise<void> {
  await changeDimensions(setId, set => set.dimensions.map((d) => {
    const index = d.categories.findIndex(c => c.id === categoryId)
    const target = direction === 'up'
      ? index - 1
      : index + 1
    if (index === -1 || target < 0 || target >= d.categories.length)
      return d
    const categories = [...d.categories]
    categories.splice(target, 0, ...categories.splice(index, 1))
    return { ...d, categories }
  }))
}

// Category Set exchange

/**
 * The file is the source of truth: a set stored under the same name is replaced whole, keeping only
 * its id and `createdAt`. All sets are written in one transaction, so a failure imports none.
 */
export async function importCategorySets(rows: ParsedCategorySet[]): Promise<{ created: number, updated: number }> {
  let created = 0
  let updated = 0

  await db.transaction('rw', db.categorySets, async () => {
    const setByName = new Map((await db.categorySets.toArray()).map(s => [s.name, s]))

    for (const row of rows) {
      const existing = setByName.get(row.name)
      await db.categorySets.put({
        ...row,
        id: existing?.id ?? crypto.randomUUID(),
        dimensions: row.dimensions.map(dimension => ({
          ...dimension,
          id: crypto.randomUUID(),
          categories: dimension.categories.map(category => ({
            ...category,
            id: crypto.randomUUID(),
          })),
        })),
        createdAt: existing?.createdAt ?? Date.now(),
      })
      if (existing)
        updated++
      else
        created++
    }
  })

  return { created, updated }
}
