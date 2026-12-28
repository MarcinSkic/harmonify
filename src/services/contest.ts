import type { Contest, ContestSettingsOverrides } from '@/db/schemas'
import type { Category, CategoryDimension, FieldLimitation, FieldMinDistance } from '@/engine'
import type { ParsedContest } from '@/lib/contestJson'
import type { LiveQuery } from '@/repositories/types'
import { contestSettingsOverridesSchema } from '@/db/schemas'
import { findDuplicateLimitationName, findDuplicateMinDistanceName, findLimitationWithDuplicatePair } from '@/lib/contestJson'
import { resolveContestSettings, sparseContestSettings } from '@/lib/gameSettings'
import { describeFirstIssue } from '@/lib/zodIssue'
import { contestRepository } from '@/repositories'

/** Name a contest gets for its only dimension until the user adds or renames dimensions. */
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

/** An import replaces the contest of the same name, so two contests sharing one would make it a guess. */
function validContestName(stored: Contest[], name: string, exceptContestId?: string): string {
  const trimmed = name.trim()
  if (!trimmed)
    throw new Error('Contest name is required')
  if (stored.some(contest => contest.name === trimmed && contest.id !== exceptContestId))
    throw new Error(`Contest "${trimmed}" already exists`)
  return trimmed
}

export async function addContest(name: string): Promise<string> {
  const id = crypto.randomUUID()
  await contestRepository.change(stored => [
    {
      id,
      name: validContestName(stored, name),
      dimensions: [
        newDimension(),
      ],
      basePoints: DEFAULT_BASE_POINTS,
      valueLimitations: [],
      minDistances: [],
      createdAt: Date.now(),
    },
  ])
  return id
}

/** Gives every dimension and category an id of its own, for a contest built from another or a file. */
function withNewIds(dimensions: ParsedContest['dimensions']): CategoryDimension[] {
  return dimensions.map(dimension => ({
    ...dimension,
    id: crypto.randomUUID(),
    categories: dimension.categories.map(category => ({
      ...category,
      id: crypto.randomUUID(),
    })),
  }))
}

/** "Name (copy)", or the first free "Name (copy N)" from 2 up. */
function freeCopyName(stored: Contest[], name: string): string {
  const taken = new Set(stored.map(contest => contest.name))
  let copyName = `${name} (copy)`
  for (let n = 2; taken.has(copyName); n++)
    copyName = `${name} (copy ${n})`
  return copyName
}

function findContestOrThrow(stored: Contest[], contestId: string): Contest {
  const contest = stored.find(contest => contest.id === contestId)
  if (!contest)
    throw new Error(`Contest ${contestId} does not exist`)
  return contest
}

/** Copies the whole contest, rules included, so that editing either one leaves the other alone. */
export async function duplicateContest(id: string): Promise<string> {
  const copyId = crypto.randomUUID()
  await contestRepository.change((stored) => {
    const source = findContestOrThrow(stored, id)
    return [
      {
        ...source,
        id: copyId,
        name: freeCopyName(stored, source.name),
        dimensions: withNewIds(source.dimensions),
        createdAt: Date.now(),
      },
    ]
  })
  return copyId
}

/** The contest with `changes` on top. A key changed to `undefined` is removed, not stored as such. */
function withChanges(contest: Contest, changes: Partial<Contest>): Contest {
  const changed = {
    ...contest,
    ...changes,
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined)
      Reflect.deleteProperty(changed, key)
  }
  return changed
}

/** Changes a contest, or does nothing when it is gone: it may have been deleted while being edited. */
function changesIfStored(stored: Contest[], contestId: string, changes: Partial<Contest>): Contest[] {
  return stored
    .filter(contest => contest.id === contestId)
    .map(contest => withChanges(contest, changes))
}

/** Works out the changes from the stored contest in one unit, so two edits cannot overwrite each other. */
async function changeContest(contestId: string, change: (contest: Contest, stored: Contest[]) => Partial<Contest>): Promise<void> {
  await contestRepository.change((stored) => {
    const contest = findContestOrThrow(stored, contestId)
    return [
      withChanges(contest, change(contest, stored)),
    ]
  })
}

/**
 * `dimensions` is deliberately not writable here: dimensions and their categories only change
 * through the functions below, which keep names unique and the contest never without a dimension.
 * Neither is `settings`: `updateContestSettings` checks the values and stores only the changed ones.
 */
export async function updateContest(id: string, data: Partial<Omit<Contest, 'id' | 'createdAt' | 'dimensions' | 'settings'>>): Promise<void> {
  if (data.basePoints !== undefined && !(Number.isFinite(data.basePoints) && data.basePoints > 0))
    throw new Error(`Base points must be a positive number, got ${data.basePoints}`)

  await contestRepository.change(stored => changesIfStored(stored, id, data.name === undefined
    ? data
    : {
        ...data,
        name: validContestName(stored, data.name, id),
      }))
}

function assertDimension(contest: Contest, dimensionId: string): void {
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

/**
 * Sorts by `name` before writing so the exported JSON is stable across saves. Rejects a duplicate
 * `name` with an error — the UI is expected to catch this earlier, but this is the last line of
 * defense before the array is trusted as one entry per field.
 */
export async function setContestValueLimitations(contestId: string, limitations: FieldLimitation[]): Promise<void> {
  const duplicateName = findDuplicateLimitationName(limitations)
  if (duplicateName)
    throw new Error(`Duplicate value limitation "${duplicateName}"`)

  const duplicatePair = findLimitationWithDuplicatePair(limitations)
  if (duplicatePair)
    throw new Error(`Duplicate pair limit "${duplicatePair.duplicate}" in value limitation "${duplicatePair.limitation.name}"`)

  const sorted = [...limitations].sort((a, b) => a.name.localeCompare(b.name))
  await contestRepository.change(stored => changesIfStored(stored, contestId, { valueLimitations: sorted }))
}

/**
 * Same contract as `setContestValueLimitations`: sorted by `name` so the exported JSON is
 * stable across saves, and a repeated `name` is rejected rather than merged — the engine reads the
 * array as one entry per field (see `src/engine/minDistance.ts`).
 */
export async function setContestMinDistances(contestId: string, distances: FieldMinDistance[]): Promise<void> {
  const duplicateName = findDuplicateMinDistanceName(distances)
  if (duplicateName)
    throw new Error(`Duplicate minimum distance "${duplicateName}"`)

  const sorted = [...distances].sort((a, b) => a.name.localeCompare(b.name))
  await contestRepository.change(stored => changesIfStored(stored, contestId, { minDistances: sorted }))
}

/**
 * Changes only the settings the patch names. Setting one back to the app's default stops storing it.
 */
export async function updateContestSettings(contestId: string, patch: ContestSettingsOverrides): Promise<void> {
  const parsed = contestSettingsOverridesSchema.safeParse(patch)
  if (!parsed.success)
    throw new Error(describeFirstIssue(parsed.error))

  await changeContest(contestId, contest => ({
    settings: sparseContestSettings(resolveContestSettings(contest.settings, parsed.data)),
  }))
}

export async function deleteContest(id: string): Promise<void> {
  await contestRepository.delete(id)
}

export async function getContest(id: string): Promise<Contest | undefined> {
  return contestRepository.get(id)
}

export function observeContest(id: string): LiveQuery<Contest | undefined> {
  return contestRepository.observe(id)
}

export async function getAllContests(): Promise<Contest[]> {
  return contestRepository.getAll()
}

export function observeAllContests(): LiveQuery<Contest[]> {
  return contestRepository.observeAll()
}

// Categories of a contest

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

// Contest exchange

/**
 * The file is the source of truth: a contest stored under the same name is replaced whole, keeping only
 * its id and `createdAt`. All contests are written as one unit, so a failure imports none.
 */
export async function importContests(rows: ParsedContest[]): Promise<{ created: number, updated: number }> {
  let created = 0
  let updated = 0

  await contestRepository.change((stored) => {
    const contestByName = new Map(stored.map(contest => [contest.name, contest]))

    return rows.map((row) => {
      const existing = contestByName.get(row.name)
      if (existing)
        updated++
      else
        created++
      return {
        ...row,
        id: existing?.id ?? crypto.randomUUID(),
        dimensions: withNewIds(row.dimensions),
        createdAt: existing?.createdAt ?? Date.now(),
      }
    })
  })

  return { created, updated }
}
