import type { PickedRound } from './categoryLimits'
import type { CategoryPoolTrack } from './categoryPool'
import type { FieldBag } from './categoryPredicate'
import type { CombinationChoice } from './combination'
import type { CategoryDimension, CategoryLimit, CategoryPoolState, FieldMinDistance } from './schemas'
import type { RandomSource } from './shuffle'
import { blockedCombinationKeys, recordOnceUsage } from './categoryLimits'
import {
  createCategoryPool,
  freezeDimensions,
  getCountsGiven,
  hasCandidates,
  isCategoryPoolExhausted,
  pickFromCategories,
  playableCombinations,
} from './categoryPool'
import { combinationKey, isFullyBlind, SKIP } from './combination'

/**
 * What a category game starts from: its own copy of the contest's dimensions and the full pools.
 * Throws when no track sits in a category of every dimension.
 */
export function startCategoryGame(
  tracks: CategoryPoolTrack[],
  dimensions: CategoryDimension[],
  random: RandomSource,
): { dimensions: CategoryDimension[], categoryPoolState: CategoryPoolState } {
  const frozenDimensions = freezeDimensions(dimensions)
  const pool = createCategoryPool(
    tracks,
    frozenDimensions.flatMap(dimension => dimension.categories),
    random,
  )
  // The setup screen gates on the coverage report's `playable` computed from this very pool, but
  // this stays as a defense against a caller that skips that gate: an unplayable pool here must
  // not drop the host into a game that can never deal a round.
  if (isCategoryPoolExhausted(pool, frozenDimensions))
    throw new Error('No track in the selected sources matches a category in every dimension')

  return {
    dimensions: frozenDimensions,
    categoryPoolState: {
      ...pool,
      // The unnarrowed counts at start are the initial counts — for the categories the same numbers
      // `createCategoryPool` wrote, plus each optional dimension's Random tile, whose union of pools
      // cannot be derived from its categories' counts later (a track may sit in several of them).
      initialCounts: {
        ...pool.initialCounts,
        ...getCountsGiven(pool, frozenDimensions, {}),
      },
    },
  }
}

/** What the rules of picking a combination read from a category game in progress. */
export interface CategoryGameState {
  readonly dimensions: CategoryDimension[]
  readonly categoryPoolState: CategoryPoolState
  readonly minDistances: FieldMinDistance[]
  readonly categoryLimit: CategoryLimit
  /** Under `once`: per team id, the keys of the combinations it has used. */
  readonly categoryLimitUsedByTeams?: Record<string, string[]>
  readonly currentTeamId?: string
  readonly rounds: readonly PickedRound[]
}

/**
 * Why a category or a combination cannot be played right now: `no-tracks` — nothing left in it
 * (given the other picks); `limit` — the category limit blocks the combination for the current team.
 */
export type PickBlockReason = 'no-tracks' | 'limit'

/**
 * The selection as a choice over every dimension — a category or `SKIP` in each — or `undefined`
 * while some dimension has neither.
 */
export function completeChoice(
  dimensions: CategoryDimension[],
  selection: CombinationChoice,
): CombinationChoice | undefined {
  if (dimensions.length === 0)
    return undefined
  const choice: CombinationChoice = {}
  for (const dimension of dimensions) {
    const value = selection[dimension.id]
    if (value === undefined)
      return undefined
    choice[dimension.id] = value
  }
  return choice
}

function playableKeys(state: CategoryPoolState, dimensions: CategoryDimension[]): string[] {
  return playableCombinations(state, dimensions).map(choice => combinationKey(dimensions, choice))
}

/**
 * The combination keys the category limit blocks for the current team. Costly under a limit, so a
 * caller asking about many choices computes them once and hands them to `isLimitBlocked` /
 * `pickBlockReason`.
 */
export function blockedKeysOfCurrentTeam(game: CategoryGameState): Set<string> {
  if (!game.currentTeamId)
    return new Set()
  return blockedCombinationKeys(
    game.categoryLimit,
    game.currentTeamId,
    game.rounds,
    game.categoryLimitUsedByTeams,
    // Enumerating combinations is the costly part, so not when nothing can be blocked.
    game.categoryLimit === 'none'
      ? []
      : playableKeys(game.categoryPoolState, game.dimensions),
  )
}

/**
 * The key the limits know a complete choice by. A fully blind round has none: it is exempt from the
 * limits, so it is never blocked and uses nothing up.
 */
function limitedKey(dimensions: CategoryDimension[], choice: CombinationChoice): string | undefined {
  return isFullyBlind(dimensions, choice)
    ? undefined
    : combinationKey(dimensions, choice)
}

/** Whether the limit blocks a complete choice. A fully blind round never is. */
export function isLimitBlocked(
  dimensions: CategoryDimension[],
  choice: CombinationChoice,
  blockedKeys: ReadonlySet<string>,
): boolean {
  const key = limitedKey(dimensions, choice)
  return key !== undefined && blockedKeys.has(key)
}

/** Why a complete choice cannot be played, `null` when it can. */
export function pickBlockReason(
  game: CategoryGameState,
  choice: CombinationChoice,
  blockedKeys: ReadonlySet<string>,
): PickBlockReason | null {
  if (!hasCandidates(game.categoryPoolState, game.dimensions, choice))
    return 'no-tracks'
  if (isLimitBlocked(game.dimensions, choice, blockedKeys))
    return 'limit'
  return null
}

/** The usage under `once` after the choice was played; under the other limits, as it was. */
function usageAfter(
  game: CategoryGameState,
  choice: CombinationChoice,
  poolStateAfterPick: CategoryPoolState,
): CategoryGameState['categoryLimitUsedByTeams'] {
  const usedByTeams = game.categoryLimitUsedByTeams
  const key = limitedKey(game.dimensions, choice)
  if (game.categoryLimit !== 'once' || !game.currentTeamId || key === undefined)
    return usedByTeams
  return {
    ...usedByTeams,
    [game.currentTeamId]: recordOnceUsage(
      usedByTeams?.[game.currentTeamId] ?? [],
      key,
      playableKeys(poolStateAfterPick, game.dimensions),
    ),
  }
}

export interface PlayedCombination {
  trackId: string
  categoryPoolState: CategoryPoolState
  /** The picked categories, in dimension order. */
  categoryIds: string[]
  /** The dimensions left to chance, in dimension order. */
  skippedDimensionIds: string[]
  /** The game's own object when the round used nothing up. */
  categoryLimitUsedByTeams?: Record<string, string[]>
}

/**
 * Deals a track for the selected combination and says what the round changes in the game, which
 * itself stays untouched. `null` when there is nothing to play: some dimension has no pick yet, no
 * track is left, or the limit blocks the combination for the current team.
 *
 * A `SKIP` in a mandatory dimension is not checked: refusing it when it is selected is up to the caller.
 */
export function playCombination(
  game: CategoryGameState,
  selection: CombinationChoice,
  /** Every track of the game, the played ones included: the minimum distances look back at them. */
  tracksById: Record<string, { fields: FieldBag }>,
  random: RandomSource,
): PlayedCombination | null {
  const { dimensions, minDistances } = game
  const choice = completeChoice(dimensions, selection)
  if (!choice || pickBlockReason(game, choice, blockedKeysOfCurrentTeam(game)) !== null)
    return null

  const fieldsById: Record<string, FieldBag> = {}
  for (const [id, track] of Object.entries(tracksById))
    fieldsById[id] = track.fields

  const { trackId, newState } = pickFromCategories(
    game.categoryPoolState,
    dimensions,
    choice,
    random,
    { fieldsById, minDistances },
  )

  return {
    trackId,
    categoryPoolState: newState,
    categoryIds: dimensions
      .map(dimension => choice[dimension.id])
      .filter(value => value !== SKIP),
    skippedDimensionIds: dimensions
      .filter(dimension => choice[dimension.id] === SKIP)
      .map(dimension => dimension.id),
    categoryLimitUsedByTeams: usageAfter(game, choice, newState),
  }
}
