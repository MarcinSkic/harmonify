import type { Category, CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { z } from 'zod'
import { categoryMatchSchema, fieldLimitationSchema, fieldMinDistanceSchema } from '@/db/schemas'

/**
 * Categories and category sets are exchanged as JSON, not CSV: a predicate is a nested structure
 * and a set is an ordered list, neither of which a flat table expresses without inventing a
 * grammar. The track overlay stays in CSV — that one really is a flat table.
 *
 * Both formats are arrays, and a single broken element is reported with its index instead of
 * failing the whole import; only text that is not JSON at all throws.
 */

export interface JsonRowError {
  index: number
  message: string
}

// Both row schemas are strict: an unknown key is a row error, not silently dropped. That is what
// keeps a file in a superseded format (see `REPLACED_*_KEYS`) from importing as something else.

const categoryJsonSchema = z.strictObject({
  displayName: z.string().min(1),
  description: z.string().optional(),
  multiplier: z.number().positive().optional(),
  match: categoryMatchSchema,
})
export type ParsedCategory = z.infer<typeof categoryJsonSchema>

/** A dimension without `optional` / `skipMultiplier` is mandatory and scores ×1 when skipped. */
const categorySetDimensionJsonSchema = z.strictObject({
  name: z.string().min(1),
  optional: z.boolean().default(false),
  skipMultiplier: z.number().positive().default(1),
  categories: z.array(z.string().min(1)),
})
export type ParsedCategorySetDimension = z.infer<typeof categorySetDimensionJsonSchema>

const categorySetJsonSchema = z.strictObject({
  name: z.string().min(1),
  basePoints: z.number().positive().default(10),
  dimensions: z.array(categorySetDimensionJsonSchema).min(1, { message: 'A set needs at least one dimension' }),
  valueLimitations: z.array(fieldLimitationSchema).default([]),
  minDistances: z.array(fieldMinDistanceSchema).default([]),
})
export type ParsedCategorySet = z.infer<typeof categorySetJsonSchema>

/**
 * Keys of an older format, mapped to what replaced them. A strict schema would already reject them,
 * but as a bare "unrecognized key" — this names the replacement, so the author knows what to fix.
 */
const REPLACED_CATEGORY_KEYS: Record<string, string> = {
  points: 'multiplier',
}
const REPLACED_CATEGORY_SET_KEYS: Record<string, string> = {
  categories: 'dimensions',
}

function findReplacedKey(raw: unknown, replacedKeys: Record<string, string>): string | undefined {
  if (typeof raw !== 'object' || raw === null)
    return undefined
  const key = Object.keys(replacedKeys).find(key => key in raw)
  return key && `\`${key}\` was replaced by \`${replacedKeys[key]}\``
}

/** Rows keep the index they had in the file, so a later uniqueness error can still point at it. */
function parseArray<TSchema extends z.ZodType>(
  text: string,
  schema: TSchema,
  entity: string,
  replacedKeys: Record<string, string>,
): { rows: Array<{ index: number, value: z.infer<TSchema> }>, errors: JsonRowError[] } {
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
    throw new TypeError(`Expected a JSON array of ${entity}`)

  const rows: Array<{ index: number, value: z.infer<TSchema> }> = []
  const errors: JsonRowError[] = []

  data.forEach((raw, index) => {
    const replaced = findReplacedKey(raw, replacedKeys)
    if (replaced) {
      errors.push({ index, message: replaced })
      return
    }

    const result = schema.safeParse(raw)
    if (!result.success) {
      const issue = result.error.issues[0]
      const path = issue?.path.join('.')
      errors.push({
        index,
        message: path
          ? `${path}: ${issue.message}`
          : issue?.message ?? `Invalid ${entity}`,
      })
      return
    }
    rows.push({ index, value: result.data })
  })

  return { rows, errors }
}

export function serializeCategoriesJSON(categories: Category[]): string {
  const sorted = [...categories].sort((a, b) => a.displayName.localeCompare(b.displayName))
  return JSON.stringify(
    sorted.map(category => ({
      displayName: category.displayName,
      ...(category.description !== undefined
        ? { description: category.description }
        : {}),
      multiplier: category.multiplier,
      match: category.match,
    })),
    null,
    2,
  )
}

/**
 * `displayName` is unique in the database (`&displayName`), so a name repeated inside the file is
 * a row error here — the collision with an already stored category is caught at import time, where
 * the database is visible.
 */
export function parseCategoriesJSON(text: string): { rows: ParsedCategory[], errors: JsonRowError[] } {
  const { rows, errors } = parseArray(text, categoryJsonSchema, 'categories', REPLACED_CATEGORY_KEYS)

  const seen = new Set<string>()
  const unique: ParsedCategory[] = []

  for (const { index, value } of rows) {
    if (seen.has(value.displayName)) {
      errors.push({ index, message: `Duplicate category "${value.displayName}" in the file` })
      continue
    }
    seen.add(value.displayName)
    unique.push(value)
  }

  return {
    rows: unique,
    errors: [...errors].sort((a, b) => a.index - b.index),
  }
}

/** A set member resolved for export: the category itself, and where it sits in the set. */
export interface CategorySetExportMember {
  category: Category
  dimensionId: string
  order: number
}

/**
 * One shape for both "export this set" and "export every set" — a one-element array versus a
 * many-element one. Dimensions keep the set's order, and membership order within a dimension is
 * the array order, which is why neither dimension ids nor the stored `order` column appear in the
 * file. A member pointing at a dimension the set no longer has has nowhere to go and is left out.
 */
export function serializeCategorySetsJSON(
  sets: Array<{ set: CategorySet, members: CategorySetExportMember[] }>,
): string {
  return JSON.stringify(
    sets.map(({ set, members }) => ({
      name: set.name,
      basePoints: set.basePoints,
      dimensions: set.dimensions.map(dimension => ({
        name: dimension.name,
        // Written only when they differ from the defaults, so a file of a set without optional
        // dimensions reads exactly as it did before they existed.
        ...(dimension.optional
          ? { optional: true }
          : {}),
        ...(dimension.skipMultiplier !== 1
          ? { skipMultiplier: dimension.skipMultiplier }
          : {}),
        categories: members
          .filter(member => member.dimensionId === dimension.id)
          .sort((a, b) => a.order - b.order)
          .map(member => member.category.displayName),
      })),
      // `exceptions` is carried through untouched — the engine ignores it, the format does not.
      // Rows written before this field existed have no `valueLimitations` at all: schemas are never
      // used as parsers on read from Dexie, so `?? []` is the fallback, not `.default([])`.
      valueLimitations: set.valueLimitations ?? [],
      // Written out explicitly for the same reason: this object is built field by field, so a new
      // column of the set only reaches the file once it is named here.
      minDistances: set.minDistances ?? [],
    })),
    null,
    2,
  )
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

/**
 * A category is a member of a set at most once, so it can sit in only one dimension: in two, the
 * same track would count towards both picks of one round. A repeat inside one dimension is not an
 * error — it means the same thing as naming it once, and the import keeps the first position.
 */
export function findCategoryInSeveralDimensions(
  dimensions: ParsedCategorySetDimension[],
): { category: string, dimensions: [string, string] } | undefined {
  const dimensionOf = new Map<string, string>()
  for (const dimension of dimensions) {
    for (const category of dimension.categories) {
      const other = dimensionOf.get(category)
      if (other !== undefined && other !== dimension.name) {
        return {
          category,
          dimensions: [other, dimension.name],
        }
      }
      dimensionOf.set(category, dimension.name)
    }
  }
  return undefined
}

export function parseCategorySetsJSON(text: string): { rows: ParsedCategorySet[], errors: JsonRowError[] } {
  const { rows, errors } = parseArray(text, categorySetJsonSchema, 'category sets', REPLACED_CATEGORY_SET_KEYS)

  const seen = new Set<string>()
  const unique: ParsedCategorySet[] = []

  for (const { index, value } of rows) {
    if (seen.has(value.name)) {
      errors.push({ index, message: `Duplicate set "${value.name}" in the file` })
      continue
    }
    const duplicateDimension = findDuplicateDimensionName(value.dimensions)
    if (duplicateDimension) {
      errors.push({ index, message: `Duplicate dimension "${duplicateDimension}" in set "${value.name}"` })
      continue
    }
    const sharedCategory = findCategoryInSeveralDimensions(value.dimensions)
    if (sharedCategory) {
      errors.push({
        index,
        message: `Category "${sharedCategory.category}" is in both dimensions "${sharedCategory.dimensions[0]}" and "${sharedCategory.dimensions[1]}" of set "${value.name}"`,
      })
      continue
    }
    const duplicateLimitation = findDuplicateLimitationName(value.valueLimitations)
    if (duplicateLimitation) {
      errors.push({ index, message: `Duplicate value limitation "${duplicateLimitation}" in set "${value.name}"` })
      continue
    }
    const duplicatePair = findLimitationWithDuplicatePair(value.valueLimitations)
    if (duplicatePair) {
      errors.push({
        index,
        message: `Duplicate pair limit "${duplicatePair.duplicate}" in value limitation "${duplicatePair.limitation.name}" of set "${value.name}"`,
      })
      continue
    }
    const duplicateDistance = findDuplicateMinDistanceName(value.minDistances)
    if (duplicateDistance) {
      errors.push({ index, message: `Duplicate minimum distance "${duplicateDistance}" in set "${value.name}"` })
      continue
    }
    seen.add(value.name)
    unique.push(value)
  }

  return {
    rows: unique,
    errors: [...errors].sort((a, b) => a.index - b.index),
  }
}
