import { z } from 'zod'

// Category predicate schemas — the grammar a category matches metadata with. One level only:
// no nesting, no `z.lazy`. Semantics of every operator live in `categoryPredicate.ts`.

/**
 * Operand map of a single condition: exactly one field name → operand. An empty map (nothing to
 * test) or several fields (an implicit, unwritten conjunction) are parse errors, never silently
 * accepted — the evaluator reads one pair and one pair only.
 */
function conditionOperandMap<TOperand extends z.ZodType>(operand: TOperand) {
  return z.record(z.string().min(1), operand)
    .refine(map => Object.keys(map).length === 1, { message: 'Condition must name exactly one field' })
}

/**
 * `z.strictObject` on every variant is deliberate: a condition that
 * names two operators (`{ is: …, gt: … }`) is **rejected**, not parsed as the first one with the
 * rest silently dropped. The JSON import of contests inherits that — such an element is a row error.
 * Do not relax it to `z.object` to make an import "more forgiving".
 */
export const conditionSchema = z.union([
  z.strictObject({
    is: conditionOperandMap(z.string()),
  }),
  z.strictObject({
    isNot: conditionOperandMap(z.string()),
  }),
  z.strictObject({
    gt: conditionOperandMap(z.number()),
  }),
  z.strictObject({
    lt: conditionOperandMap(z.number()),
  }),
  z.strictObject({
    contains: conditionOperandMap(z.string()),
  }),
  z.strictObject({
    inTheRange: conditionOperandMap(z.tuple([
      z.number(),
      z.number(),
    ])),
  }),
  z.strictObject({
    isMissing: conditionOperandMap(z.boolean()),
  }),
  z.strictObject({
    isPresent: conditionOperandMap(z.boolean()),
  }),
])
export type Condition = z.infer<typeof conditionSchema>

export const categoryMatchSchema = z.union([
  z.strictObject({
    all: z.array(conditionSchema).min(1),
  }),
  z.strictObject({
    any: z.array(conditionSchema).min(1),
  }),
])
export type CategoryMatch = z.infer<typeof categoryMatchSchema>

/** A category belongs to one dimension of one contest: it lives in `CategoryDimension.categories`. */
export const categorySchema = z.object({
  id: z.uuid(),
  /** Unique within the whole contest, across its dimensions. */
  displayName: z.string().trim().min(1, { message: 'Display name is required' }),
  description: z.string().optional(),
  /**
   * Scales the contest's `basePoints`: a round is worth `basePoints × Π multiplier` over the categories
   * picked in it (one per dimension). Defaults to 1, so a category without one still scores.
   */
  multiplier: z.number().positive().default(1),
  match: categoryMatchSchema,
})
export type Category = z.infer<typeof categorySchema>

// Value limitation schemas — deduplication rules carried by a contest. A
// `FieldLimitation` is a value object living inside a contest's `valueLimitations` array: no `id`, no
// `createdAt` — its identity is its `name` within one contest.

export const multiValueModeSchema = z.enum(['all', 'first'])
export type MultiValueMode = z.infer<typeof multiValueModeSchema>

/** Per-value overrides: validated and stored, deliberately ignored by the engine. */
export const otherValueExceptionSchema = z.strictObject({
  value: z.string().min(1),
  limit: z.number().int().min(0),
})
export type OtherValueException = z.infer<typeof otherValueExceptionSchema>

export const otherValueLimitSchema = z.strictObject({
  name: z.string().min(1),
  limit: z.number().int().min(0),
  multiValue: multiValueModeSchema.optional(),
  exceptions: z.array(otherValueExceptionSchema).optional(),
})
export type OtherValueLimit = z.infer<typeof otherValueLimitSchema>

export const fieldExceptionSchema = z.strictObject({
  value: z.string().min(1),
  selfLimit: z.number().int().min(0).optional(),
  otherValuesLimit: z.array(otherValueLimitSchema).optional(),
})
export type FieldException = z.infer<typeof fieldExceptionSchema>

export const fieldLimitationSchema = z.strictObject({
  name: z.string().min(1),
  selfLimit: z.number().int().min(0).optional(),
  multiValue: multiValueModeSchema.optional(),
  otherValuesLimit: z.array(otherValueLimitSchema).optional(),
  exceptions: z.array(fieldExceptionSchema).optional(),
})
export type FieldLimitation = z.infer<typeof fieldLimitationSchema>

// Minimum distance schemas — spacing rules carried by a contest. Like
// `FieldLimitation`, a `FieldMinDistance` is a value object living inside a contest's `minDistances`
// array: its identity is its `name` within one contest.
//
// The minimum is 2, not 1: two tracks can never stand closer than one round apart, so `distance: 1`
// would be a rule that blocks nothing. 2 — "not back to back" — is the tightest rule that does
// anything, so a rule below it is a mistake rather than a preference, and is refused on the way in.

export const fieldMinDistanceSchema = z.strictObject({
  name: z.string().min(1),
  distance: z.number().int().min(2, {
    message: 'Distance must be at least 2 — two tracks are never closer than one round apart, so 1 would block nothing',
  }),
})
export type FieldMinDistance = z.infer<typeof fieldMinDistanceSchema>

// A dimension is a value object living inside a contest's `dimensions` array, like `valueLimitations`:
// a team picks exactly one category in each dimension of the contest, and the round's pool is the
// intersection of the picked categories. Dimensions are peers — none of them is the "base" one.
// An optional dimension may be left to chance instead: it then contributes any of its categories,
// and its `skipMultiplier` stands in for the multiplier a picked category would have brought.

export const categoryDimensionSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1),
  optional: z.boolean().default(false),
  skipMultiplier: z.number().positive().default(1),
  /** In display order. */
  categories: z.array(categorySchema),
})
export type CategoryDimension = z.infer<typeof categoryDimensionSchema>

export const categoryLimitSchema = z.enum(['none', 'no-streak', 'once'])
export type CategoryLimit = z.infer<typeof categoryLimitSchema>

export const trackPoolStateSchema = z.object({
  availableTrackIds: z.array(z.string()),
  playedTrackIds: z.array(z.string()),
})
export type TrackPoolState = z.infer<typeof trackPoolStateSchema>

export const categoryPoolStateSchema = z.object({
  categoryPools: z.record(z.string(), z.array(z.string())),
  playedTrackIds: z.array(z.string()),
  initialCounts: z.record(z.string(), z.number()),
})
export type CategoryPoolState = z.infer<typeof categoryPoolStateSchema>

/** How well a team did in a round of a local game. */
export const localGuessLevelSchema = z.enum(['full', 'artist', 'none', 'takeover'])
export type LocalGuessLevel = z.infer<typeof localGuessLevelSchema>
