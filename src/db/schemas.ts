import { z } from 'zod'
import { localGuessLevelSchema } from '@/types'

export const playbackRangeSchema = z.object({
  startMs: z.number(),
  endMs: z.number(),
})
export type PlaybackRange = z.infer<typeof playbackRangeSchema>

// Track overlay schema (local annotations layered on top of a Navidrome library)

export const trackOverlaySchema = z.object({
  id: z.string(), // deriveOverlayKey() result — table's primary key
  musicBrainzId: z.string().optional(),
  albumId: z.string().optional(),
  discNumber: z.number().optional(),
  track: z.number().optional(),
  title: z.string(),
  artist: z.string().optional(),
  playbackRange: playbackRangeSchema.nullable(),
  previewImageUrl: z.string().optional(),
  enabled: z.boolean().default(true),
  customFields: z.record(z.string(), z.string()).default({}),
  updatedAt: z.number(),
})
export type TrackOverlay = z.infer<typeof trackOverlaySchema>

// Overlay field registry — the user-defined metadata fields a category predicate can read
// alongside Navidrome tags. Name + type only: no aliases, no value validation rules.

export const overlayFieldSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['text', 'number']),
  createdAt: z.number(),
})
export type OverlayField = z.infer<typeof overlayFieldSchema>

// Category predicate schemas — the grammar a category matches metadata with. One level only:
// no nesting, no `z.lazy`. Semantics of every operator live in `src/lib/categoryPredicate.ts`.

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
 * `z.strictObject` on every variant is deliberate and accepted at the plan level: a condition that
 * names two operators (`{ is: …, gt: … }`) is **rejected**, not parsed as the first one with the
 * rest silently dropped. The JSON import of §8 inherits that — such an element is a row error.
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

// Value limitation schemas — deduplication rules carried by a contest (v5 §4.3). A
// `FieldLimitation` is a value object living inside a contest's `valueLimitations` array, not a table
// row: no `id`, no `createdAt` — its identity is its `name` within one contest.

export const multiValueModeSchema = z.enum(['all', 'first'])
export type MultiValueMode = z.infer<typeof multiValueModeSchema>

/** Per-value overrides: validated and stored, deliberately ignored by the engine (v5.x). */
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

// Minimum distance schemas — spacing rules carried by a contest (v5 §4.4). Like
// `FieldLimitation`, a `FieldMinDistance` is a value object living inside a contest's `minDistances`
// array, not a table row: its identity is its `name` within one contest.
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

export const trackStartModeSchema = z.enum(['beginning', 'random'])
export type TrackStartMode = z.infer<typeof trackStartModeSchema>

/**
 * The game settings a contest can carry. Stricter than `localGameSettingsSchema`, which describes
 * games already stored: these values also come from hand-written files.
 */
export const contestSettingsSchema = z.strictObject({
  /** `null` plays until the pool is exhausted. */
  maxRounds: z.number().int().positive().nullable(),
  trackDuration: z.number().int().min(1).max(30),
  categoryLimit: categoryLimitSchema,
  trackStartMode: trackStartModeSchema,
  /** Percent of the track, `[from, to]`. */
  randomStartRange: z.tuple([
    z.number().min(0).max(100),
    z.number().min(0).max(100),
  ]).refine(([from, to]) => from <= to, { message: 'The range must not start after it ends' }),
  overridePlaybackRange: z.boolean(),
  partialPoints: z.number().int().min(0),
  breakDurationBetweenRounds: z.number().int().min(1),
  showTrackCategories: z.boolean(),
})
export type ContestSettings = z.infer<typeof contestSettingsSchema>

/** One layer of settings: a missing key means the value of the layer below (`src/lib/gameSettings.ts`). */
export const contestSettingsOverridesSchema = contestSettingsSchema.partial()
export type ContestSettingsOverrides = z.infer<typeof contestSettingsOverridesSchema>

export const contestSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
  /** Never empty: a contest always has at least one dimension to put categories in. */
  dimensions: z.array(categoryDimensionSchema).min(1),
  /** What a round is worth before the picked categories' multipliers are applied. */
  basePoints: z.number().positive().default(10),
  /** Deduplication rules trimming the pool of this play-through. Repeating one across contests is OK. */
  valueLimitations: z.array(fieldLimitationSchema).default([]),
  /** How many rounds must separate two tracks sharing a value in the named field. */
  minDistances: z.array(fieldMinDistanceSchema).default([]),
  /** Only what differs from the app's defaults; left out when nothing does. */
  settings: contestSettingsOverridesSchema.optional(),
  createdAt: z.number(),
})
export type Contest = z.infer<typeof contestSchema>

export const playlistBasedCategorySchema = z.object({
  id: z.string(),
  type: z.literal('playlist-based'),
  displayName: z.string(),
  playlistId: z.string(),
  points: z.number(),
})
export type PlaylistBasedCategory = z.infer<typeof playlistBasedCategorySchema>

// Link preview schemas

export const linkPreviewStatusSchema = z.enum(['pending', 'fetched', 'error'])
export type LinkPreviewStatus = z.infer<typeof linkPreviewStatusSchema>

export const linkPreviewSchema = z.object({
  url: z.string(),
  imageBlob: z.instanceof(Blob).optional(),
  status: linkPreviewStatusSchema,
  fetchedAt: z.number().optional(),
  error: z.string().optional(),
  retryCount: z.number().default(0),
  nextRetryAt: z.number().optional(),
})
export type LinkPreview = z.infer<typeof linkPreviewSchema>

// Game result schemas

export const teamRoundScoreSchema = z.object({
  teamId: z.string(),
  teamName: z.string(),
  points: z.number(),
  result: localGuessLevelSchema,
})
export type TeamRoundScore = z.infer<typeof teamRoundScoreSchema>

export const roundResultSchema = z.object({
  roundNumber: z.number(),
  trackId: z.string(),
  trackSourceId: z.string(),
  trackName: z.string(),
  trackArtists: z.array(z.string()),
  albumName: z.string(),
  /** Navidrome cover id. Never a URL: a cover URL carries the user's credentials. */
  coverArt: z.string().optional(),
  previewImageUrl: z.string().optional(),
  /**
   * The picked categories in dimension order; dimensions left to chance are in
   * `skippedDimensionIds` instead. Both empty for a forced track.
   */
  categoryIds: z.array(z.string()).optional(),
  skippedDimensionIds: z.array(z.string()).optional(),
  /** Composite name of the combination ("Medium · Series"), so a result renders without the contest. */
  categoryName: z.string().optional(),
  /** `combinationPoints` of the round — what a full guess was worth. */
  categoryPoints: z.number().optional(),
  currentTeamId: z.string().optional(),
  currentTeamName: z.string().optional(),
  teamScores: z.array(teamRoundScoreSchema),
})
export type RoundResult = z.infer<typeof roundResultSchema>

export const gameResultSchema = z.object({
  id: z.uuid(),
  createdAt: z.number(),
  finishedAt: z.number(),
  gameMode: z.enum(['random', 'category']),
  teams: z.array(z.object({
    id: z.string(),
    name: z.string(),
    totalScore: z.number(),
  })),
  rounds: z.array(roundResultSchema),
  selectedPlaylists: z.array(z.object({
    id: z.string(),
    name: z.string(),
    coverArt: z.string().optional(),
  })),
})
export type GameResult = z.infer<typeof gameResultSchema>

// Local game schemas

export const trackPoolStateSchema = z.object({
  availableTrackIds: z.array(z.uuid()),
  playedTrackIds: z.array(z.uuid()),
})
export type TrackPoolState = z.infer<typeof trackPoolStateSchema>

export const categoryPoolStateSchema = z.object({
  categoryPools: z.record(z.string(), z.array(z.string())),
  playedTrackIds: z.array(z.string()),
  initialCounts: z.record(z.string(), z.number()),
})
export type CategoryPoolState = z.infer<typeof categoryPoolStateSchema>

export const localGameTeamSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  score: z.number(),
  roundScores: z.array(z.number()),
  disabled: z.boolean().default(false),
})
export type LocalGameTeam = z.infer<typeof localGameTeamSchema>

export const localGameGameModeSchema = z.enum(['random', 'category'])
export type LocalGameGameMode = z.infer<typeof localGameGameModeSchema>

export const localGameSettingsSchema = z.object({
  trackDuration: z.number(),
  gameMode: localGameGameModeSchema,
  hostSeesAnswer: z.boolean(),
  maxRounds: z.number().nullable(),
  partialPoints: z.number().default(2),
  breakDurationBetweenRounds: z.number().default(3),
  saveGame: z.boolean().default(true),
  showTrackCategories: z.boolean().default(true),
  categoryLimit: categoryLimitSchema.default('none'),
  generatePlaylistCategories: z.boolean().default(false),
  generatedCategoryPoints: z.number().default(10),
  standardPoints: z.number().default(10),
  trackStartMode: trackStartModeSchema.default('beginning'),
  randomStartRange: z.tuple([
    z.number(),
    z.number(),
  ]).default([0, 100]),
  overridePlaybackRange: z.boolean().default(false),
})
export type LocalGameSettings = z.infer<typeof localGameSettingsSchema>

// Navidrome game source schemas, needed here so `localGameSchema` can freeze a Navidrome-sourced
// pool inside a `LocalGame`

export const navidromeGameSourceRefSchema = z.object({
  type: z.enum(['album', 'playlist']),
  id: z.string(),
  name: z.string(),
  coverArt: z.string().optional(),
})
export type NavidromeGameSourceRef = z.infer<typeof navidromeGameSourceRefSchema>

export const frozenNavidromeTrackSchema = z.object({
  // song.id — an ephemeral handle, only valid for the lifetime of this frozen game (see the note on
  // `materializePool` in `src/services/navidromeGameSource.ts`)
  id: z.string(),
  overlayKey: z.string(),
  title: z.string(),
  artist: z.string().optional(),
  albumName: z.string().optional(),
  albumId: z.string().optional(),
  coverArt: z.string().optional(),
  durationMs: z.number().optional(),
  playbackRange: playbackRangeSchema.nullable(),
  previewImageUrl: z.string().optional(),
  /**
   * Navidrome tags ∪ overlay fields — what a category predicate is evaluated against.
   *
   * Games frozen before this field existed have **no** `fields` at all: `localGameSchema` is never
   * used as a parser (games are read straight out of Dexie), so this `.default({})` does not fire on
   * read. Anything reading `fields` off a stored game must write `track.fields ?? {}`.
   */
  fields: z.record(z.string(), z.array(z.string())).default({}),
})
export type FrozenNavidromeTrack = z.infer<typeof frozenNavidromeTrackSchema>

export const localGameStatusSchema = z.enum(['setup', 'playing', 'finished'])
export type LocalGameStatus = z.infer<typeof localGameStatusSchema>

export const localGameRoundPhaseSchema = z.enum([
  'pickingCategory',
  'playing',
  'scoring',
  'leaderboard',
])
export type LocalGameRoundPhase = z.infer<typeof localGameRoundPhaseSchema>

export const localGameSchema = z.object({
  id: z.uuid(),
  createdAt: z.number(),
  status: localGameStatusSchema,
  teams: z.array(localGameTeamSchema),
  settings: localGameSettingsSchema,
  currentRound: z.number(),
  trackPoolState: trackPoolStateSchema,
  categoryPoolState: categoryPoolStateSchema.optional(),
  selectedPlaylistIds: z.array(z.string()),
  currentTrackId: z.string().optional(),
  /**
   * The picked categories of the round being played, in dimension order; dimensions left to chance
   * are in `currentSkippedDimensionIds` instead. Both empty for a host-forced track.
   */
  currentCategoryIds: z.array(z.string()).optional(),
  /**
   * Dimensions left to chance in the round being played. Tells a fully blind round (no categories,
   * every dimension here) apart from a host-forced track (both empty).
   */
  currentSkippedDimensionIds: z.array(z.string()).default([]),
  currentTeamId: z.string().optional(),
  takeoverTeamId: z.string().optional(),
  roundPhase: localGameRoundPhaseSchema,
  rounds: z.array(roundResultSchema).default([]),
  /** Per team, the `combinationKey`s the `once` limit has used up since its last reset. */
  categoryLimitUsedByTeams: z.record(z.string(), z.array(z.string())).optional(),
  ephemeralCategories: z.array(playlistBasedCategorySchema).optional(),
  source: z.enum(['library', 'navidrome']).optional(), // missing = pre-migration game
  navidromeTracks: z.record(z.string(), frozenNavidromeTrackSchema).optional(), // keyed by song.id
  navidromeSources: z.array(navidromeGameSourceRefSchema).optional(),
  /**
   * Spacing rules frozen from the contest when the game started, so editing the contest mid-game
   * does not change the running match. Games frozen before this field existed simply lack it —
   * `localGameSchema` is never used as a parser (games are read straight out of Dexie), so readers
   * must write `game.minDistances ?? []` instead of relying on a default.
   */
  minDistances: z.array(fieldMinDistanceSchema).optional(),
  /**
   * The contest's dimensions with their whole categories, and its `basePoints`, frozen at start for the
   * same reason as `minDistances` — neither what a category is nor what a combination is worth may
   * change mid-match. Category mode only: a random game carries neither.
   */
  dimensions: z.array(categoryDimensionSchema).optional(),
  basePoints: z.number().positive().optional(),
})
export type LocalGame = z.infer<typeof localGameSchema>
