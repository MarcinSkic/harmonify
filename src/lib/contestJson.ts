import type { CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { z } from 'zod'
import { categoryDimensionSchema, categorySchema, categorySetSchema } from '@/db/schemas'
import { describeFirstIssue } from './zodIssue'

/**
 * Category sets are exchanged as JSON, not CSV: a set nests dimensions, categories and predicates,
 * which a flat table does not express without inventing a grammar. The track overlay stays in CSV —
 * that one really is a flat table.
 *
 * A file is an array of whole sets, one or many. A broken set is reported with its index and left out
 * whole instead of failing the import; only text that is not a JSON array throws.
 */

export interface JsonRowError {
  index: number
  message: string
}

// The stored shapes minus what only the database needs, and strict at every level: an unknown key is
// an error, not silently dropped.

const categoryJsonSchema = z.strictObject(categorySchema.omit({ id: true }).shape, {
  error: issue => typeof issue.input === 'string'
    ? `Expected a whole category, got only the name "${issue.input}" — files from before sets owned their categories are not supported`
    : undefined,
})

const categoryDimensionJsonSchema = z.strictObject({
  ...categoryDimensionSchema.omit({ id: true }).shape,
  categories: z.array(categoryJsonSchema),
})

const categorySetJsonSchema = z.strictObject({
  ...categorySetSchema.omit({ id: true, createdAt: true }).shape,
  dimensions: z.array(categoryDimensionJsonSchema).min(1, { message: 'A set needs at least one dimension' }),
})
export type ParsedCategorySet = z.infer<typeof categorySetJsonSchema>

/** One shape for "export this set" and "export every set". Array order is the display order. */
export function serializeCategorySetsJSON(sets: CategorySet[]): string {
  return JSON.stringify(
    // Built field by field, so that a new column of the set reaches the file only once named here.
    sets.map(set => ({
      name: set.name,
      basePoints: set.basePoints,
      dimensions: set.dimensions.map(dimension => ({
        name: dimension.name,
        // Written only when they differ from the defaults, so a file stays as short as its set.
        ...(dimension.optional
          ? { optional: true }
          : {}),
        ...(dimension.skipMultiplier !== 1
          ? { skipMultiplier: dimension.skipMultiplier }
          : {}),
        categories: dimension.categories.map(({ displayName, description, multiplier, match }) => ({
          displayName,
          // `JSON.stringify` leaves the key out when there is no description.
          description,
          multiplier,
          match,
        })),
      })),
      // `exceptions` is carried through untouched — the engine ignores it, the format does not.
      valueLimitations: set.valueLimitations,
      minDistances: set.minDistances,
    })),
    null,
    2,
  )
}

/** File name for one exported set: its name without the characters file systems refuse. */
export function categorySetFileName(name: string): string {
  // eslint-disable-next-line no-control-regex -- control characters are exactly what has to go
  const safe = name.replace(/[\u0000-\u001F\\/:*?"<>|]+/g, '-').slice(0, 100).trim()
  return `${safe || 'category-set'}.json`
}

/** A limitation's `name` is its identity within one set — a repeat is a row error, not a merge. */
export function findDuplicateLimitationName(limitations: FieldLimitation[]): string | undefined {
  const seen = new Set<string>()
  for (const limitation of limitations) {
    if (seen.has(limitation.name))
      return limitation.name
    seen.add(limitation.name)
  }
  return undefined
}

/**
 * A pair limit's `name` is the Y field it counts against. A repeat within one entry's
 * `otherValuesLimit` would resolve to the same (X, Y) counter through two separate limits — the
 * engine (`valuesLimitations.ts`) charges it once per limit, i.e. more than once per admitted
 * track, silently doubling the cut. Rejected here, not merged or summed.
 */
export function findDuplicatePairLimitationName(otherValuesLimit: Array<{ name: string }>): string | undefined {
  const seen = new Set<string>()
  for (const pair of otherValuesLimit) {
    if (seen.has(pair.name))
      return pair.name
    seen.add(pair.name)
  }
  return undefined
}

/** First entry (if any) whose own `otherValuesLimit` repeats a pair `name`, with the repeated name. */
export function findLimitationWithDuplicatePair(
  limitations: FieldLimitation[],
): { limitation: FieldLimitation, duplicate: string } | undefined {
  for (const limitation of limitations) {
    const duplicate = findDuplicatePairLimitationName(limitation.otherValuesLimit ?? [])
    if (duplicate)
      return { limitation, duplicate }
  }
  return undefined
}

/**
 * A minimum distance's `name` is its identity within one set. Two entries for `work` are two
 * different answers to the same question, not a sum — the same class of silent error Phase 3
 * rejected for `otherValuesLimit`, so it is a row error here too rather than a merge.
 */
export function findDuplicateMinDistanceName(distances: FieldMinDistance[]): string | undefined {
  const seen = new Set<string>()
  for (const distance of distances) {
    if (seen.has(distance.name))
      return distance.name
    seen.add(distance.name)
  }
  return undefined
}

/** A dimension's `name` is its label in the picker — two dimensions of one set may not share it. */
export function findDuplicateDimensionName(dimensions: Array<{ name: string }>): string | undefined {
  const seen = new Set<string>()
  for (const dimension of dimensions) {
    if (seen.has(dimension.name))
      return dimension.name
    seen.add(dimension.name)
  }
  return undefined
}

/** A category's name is unique in the whole set, so a repeat is an error in any dimension. */
function findRepeatedCategory(
  dimensions: ParsedCategorySet['dimensions'],
): { category: string, dimensions: [string, string] } | undefined {
  const dimensionOf = new Map<string, string>()
  for (const dimension of dimensions) {
    for (const { displayName } of dimension.categories) {
      const other = dimensionOf.get(displayName)
      if (other !== undefined) {
        return {
          category: displayName,
          dimensions: [other, dimension.name],
        }
      }
      dimensionOf.set(displayName, dimension.name)
    }
  }
  return undefined
}

/** What the schema cannot see: names repeated within one set. */
function findRepeat(set: ParsedCategorySet): string | undefined {
  const dimension = findDuplicateDimensionName(set.dimensions)
  if (dimension)
    return `Duplicate dimension "${dimension}" in set "${set.name}"`

  const category = findRepeatedCategory(set.dimensions)
  if (category) {
    const [first, second] = category.dimensions
    return first === second
      ? `Category "${category.category}" is repeated in dimension "${first}" of set "${set.name}"`
      : `Category "${category.category}" is in both dimensions "${first}" and "${second}" of set "${set.name}"`
  }

  const limitation = findDuplicateLimitationName(set.valueLimitations)
  if (limitation)
    return `Duplicate value limitation "${limitation}" in set "${set.name}"`

  const pair = findLimitationWithDuplicatePair(set.valueLimitations)
  if (pair)
    return `Duplicate pair limit "${pair.duplicate}" in value limitation "${pair.limitation.name}" of set "${set.name}"`

  const distance = findDuplicateMinDistanceName(set.minDistances)
  if (distance)
    return `Duplicate minimum distance "${distance}" in set "${set.name}"`

  return undefined
}

function describeOutdatedEntry(raw: unknown): string | undefined {
  if (typeof raw !== 'object' || raw === null || 'dimensions' in raw)
    return undefined
  if ('displayName' in raw && 'match' in raw)
    return 'This is a categories file from an older version — categories are now part of a category set'
  if ('categories' in raw)
    return '`categories` was replaced by `dimensions`'
  return undefined
}

export function parseCategorySetsJSON(text: string): { rows: ParsedCategorySet[], errors: JsonRowError[] } {
  let data: unknown
  try {
    data = JSON.parse(text)
  }
  catch (error) {
    throw new Error(`JSON parse error: ${error instanceof Error
      ? error.message
      : String(error)}`)
  }

  if (!Array.isArray(data))
    throw new TypeError('Expected a JSON array of category sets')

  const seen = new Set<string>()
  const rows: ParsedCategorySet[] = []
  const errors: JsonRowError[] = []

  data.forEach((raw, index) => {
    // The strict schema rejects files of older versions too, but without saying what they are.
    const outdated = describeOutdatedEntry(raw)
    if (outdated) {
      errors.push({ index, message: outdated })
      return
    }

    const result = categorySetJsonSchema.safeParse(raw)
    if (!result.success) {
      errors.push({
        index,
        message: describeFirstIssue(result.error),
      })
      return
    }

    const set = result.data
    const repeat = seen.has(set.name)
      ? `Duplicate set "${set.name}" in the file`
      : findRepeat(set)
    if (repeat) {
      errors.push({ index, message: repeat })
      return
    }
    seen.add(set.name)
    rows.push(set)
  })

  return { rows, errors }
}
