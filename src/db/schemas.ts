import { z } from 'zod'
import {
  categoryDimensionSchema,
  categoryLimitSchema,
  categoryPoolStateSchema,
  fieldLimitationSchema,
  fieldMinDistanceSchema,
  localGuessLevelSchema,
  trackPoolStateSchema,
} from '@/engine'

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

export const localGameTeamSchema = z.object({
  /** In a room that of the team there. */
  id: z.string(),
  name: z.string(),
  score: z.number(),
  roundScores: z.array(z.number()),
  disabled: z.boolean(),
})
export type LocalGameTeam = z.infer<typeof localGameTeamSchema>

export const localGameGameModeSchema = z.enum(['random', 'category'])
export type LocalGameGameMode = z.infer<typeof localGameGameModeSchema>

export const localGameSettingsSchema = z.object({
  trackDuration: z.number(),
  gameMode: localGameGameModeSchema,
  hostSeesAnswer: z.boolean(),
  maxRounds: z.number().nullable(),
  partialPoints: z.number(),
  breakDurationBetweenRounds: z.number(),
  saveGame: z.boolean(),
  showTrackCategories: z.boolean(),
  categoryLimit: categoryLimitSchema,
  standardPoints: z.number(),
  trackStartMode: trackStartModeSchema,
  randomStartRange: z.tuple([
    z.number(),
    z.number(),
  ]),
  overridePlaybackRange: z.boolean(),
  /** Only in a game started in a room. Without it teams answer aloud. */
  answersOnDevices: z.boolean().optional(),
  /** What the right answer of a team out of turn is worth in category mode. Without it half of the round. */
  outOfTurnPercent: z.number().optional(),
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
  /** Navidrome tags ∪ overlay fields — what a category predicate is evaluated against. */
  fields: z.record(z.string(), z.array(z.string())),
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

/**
 * Never used as a parser: games are read straight out of Dexie, so a `.default()` here would not fire.
 * A field added later has to be optional, or older rows upgraded.
 */
export const localGameSchema = z.object({
  id: z.uuid(),
  createdAt: z.number(),
  /** The room it was started in, absent for a local game. */
  roomId: z.string().optional(),
  status: localGameStatusSchema,
  teams: z.array(localGameTeamSchema),
  settings: localGameSettingsSchema,
  currentRound: z.number(),
  trackPoolState: trackPoolStateSchema,
  categoryPoolState: categoryPoolStateSchema.optional(),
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
  currentSkippedDimensionIds: z.array(z.string()),
  currentTeamId: z.string().optional(),
  takeoverTeamId: z.string().optional(),
  roundPhase: localGameRoundPhaseSchema,
  rounds: z.array(roundResultSchema),
  /** Per team, the `combinationKey`s the `once` limit has used up since its last reset. */
  categoryLimitUsedByTeams: z.record(z.string(), z.array(z.string())).optional(),
  navidromeTracks: z.record(z.string(), frozenNavidromeTrackSchema), // keyed by song.id
  navidromeSources: z.array(navidromeGameSourceRefSchema),
  /**
   * Spacing rules frozen from the contest when the game started, so editing the contest mid-game
   * does not change the running match. Empty in random mode, which has no contest.
   */
  minDistances: z.array(fieldMinDistanceSchema),
  /**
   * The contest's dimensions with their whole categories, and its `basePoints`, frozen at start for the
   * same reason as `minDistances` — neither what a category is nor what a combination is worth may
   * change mid-match. Category mode only: a random game carries neither.
   */
  dimensions: z.array(categoryDimensionSchema).optional(),
  basePoints: z.number().positive().optional(),
})
export type LocalGame = z.infer<typeof localGameSchema>
