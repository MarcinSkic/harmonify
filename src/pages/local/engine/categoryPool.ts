import type { Category, CategoryMatch, CategoryPoolState, FieldMinDistance, FrozenCategory, FrozenDimension } from '@/db/schemas'
import type { FieldBag } from '@/lib/categoryPredicate'
import type { MinDistanceChoice } from '@/lib/minDistance'
import { matchesCategory } from '@/lib/categoryPredicate'
import { selectByMinDistance } from '@/lib/minDistance'
import { shuffle } from '@/lib/shuffle'

/** Since Phase 2 a pool is built from predicate categories and nothing else. */
export type EngineCategory = Category

export type { FrozenDimension }

/** A set's dimension with its categories resolved — what a game is started from. */
export interface DimensionWithCategories {
  id: string
  name: string
  optional: boolean
  skipMultiplier: number
  categories: EngineCategory[]
}

function freezeCategory({ id, displayName, description, match, multiplier }: EngineCategory): FrozenCategory {
  return {
    id,
    displayName,
    description,
    // `match` is nested, so it needs a deep copy; `structuredClone` would throw on a reactive one.
    match: JSON.parse(JSON.stringify(match)) as CategoryMatch,
    multiplier,
  }
}

/** Copies the dimensions with their categories, sharing nothing with the set they came from. */
export function freezeDimensions(dimensions: DimensionWithCategories[]): FrozenDimension[] {
  return dimensions.map(dimension => ({
    id: dimension.id,
    name: dimension.name,
    optional: dimension.optional,
    skipMultiplier: dimension.skipMultiplier,
    categories: dimension.categories.map(freezeCategory),
  }))
}

/**
 * All the pool needs off a track: an id to play and the metadata bag its predicate is tested
 * against. `PlaylistBasedCategory` no longer builds pools — it read `playlistIds`, which this shape
 * does not carry — and survives only so games frozen in Phase 1 still show their category names.
 */
export interface CategoryPoolTrack {
  id: string
  fields: FieldBag
}

export function createCategoryPool(
  tracks: CategoryPoolTrack[],
  categories: EngineCategory[],
): CategoryPoolState {
  const categoryPools: Record<string, string[]> = {}
  for (const category of categories) {
    const matchingIds = tracks
      .filter(track => matchesCategory(track.fields, category.match))
      .map(track => track.id)
    categoryPools[category.id] = shuffle(matchingIds)
  }

  const initialCounts: Record<string, number> = {}
  for (const [id, ids] of Object.entries(categoryPools))
    initialCounts[id] = ids.length

  return { categoryPools, playedTrackIds: [], initialCounts }
}

/**
 * What the spacing rules of the running game need on top of the pool state. Both halves default to
 * empty, and an empty rule list is the identity in `selectByMinDistance`, so a caller that knows
 * nothing about distances — or a game frozen before they existed — keeps playing exactly as before.
 */
export interface CategoryPickContext {
  /**
   * Field bag per track id, for the candidates and for the already played tracks alike. An id
   * missing from here yields an empty bag, which no rule constrains: that is how a game sourced
   * from the local library, which carries no `fields` at all, plays as if the rules were absent.
   */
  fieldsById: Record<string, FieldBag>
  minDistances: FieldMinDistance[]
}

const NO_SPACING: CategoryPickContext = { fieldsById: {}, minDistances: [] }

/**
 * The value a round's choice holds for a dimension left to chance ("Random"). A category id is a
 * UUID, so it can never collide with this.
 */
export const SKIP = '*'

/**
 * A round's pick: per dimension id, the picked category id or `SKIP`. A dimension without an entry
 * has nothing picked yet — the picker's selection is a partial choice.
 *
 * `SKIP` in a mandatory dimension is refused by the store when it is selected; the engine does not
 * check it again.
 */
export type CombinationChoice = Record<string, string>

/** How a dimension left to chance shows up in a combination key and in the picker's counts. */
export function skipToken(dimensionId: string): string {
  return `${SKIP}${dimensionId}`
}

/**
 * Rebuilds the choice of a round stored as `categoryIds` + `skippedDimensionIds`: each picked
 * category goes back to the dimension that holds it. A dimension matched by neither stays empty.
 */
export function choiceFromCategoryIds(
  dimensions: FrozenDimension[],
  categoryIds: string[],
  skippedDimensionIds: string[] = [],
): CombinationChoice {
  const picked = new Set(categoryIds)
  const skipped = new Set(skippedDimensionIds)
  const choice: CombinationChoice = {}
  for (const dimension of dimensions) {
    if (skipped.has(dimension.id)) {
      choice[dimension.id] = SKIP
      continue
    }
    const category = dimension.categories.find(c => picked.has(c.id))
    if (category)
      choice[dimension.id] = category.id
  }
  return choice
}

/**
 * Pool lookups for one call: the pool of a picked category, or — for `SKIP` — the union of every
 * pool of the dimension, deduplicated (a track may match two categories of one dimension) and built
 * once however often it is asked for. `undefined` for a category id the pool state never saw.
 */
function poolReader(state: CategoryPoolState): (dimension: FrozenDimension, value: string) => string[] | undefined {
  const unions = new Map<string, string[]>()
  return (dimension, value) => {
    if (value !== SKIP)
      return state.categoryPools[value]
    let union = unions.get(dimension.id)
    if (!union) {
      union = [
        ...new Set(dimension.categories.flatMap(category => state.categoryPools[category.id] ?? [])),
      ]
      unions.set(dimension.id, union)
    }
    return union
  }
}

/**
 * The intersection of what every dimension of the choice contributes, in the order of the first
 * picked category's pool — `createCategoryPool` already shuffled it, and a filtered subset of a
 * uniform shuffle is still uniform (decision F4.4). `fromUnion` is set when only skipped dimensions
 * contribute: a union of shuffled pools is not in uniform order, so the caller must reshuffle.
 */
function intersectChoice(
  readPool: ReturnType<typeof poolReader>,
  dimensions: FrozenDimension[],
  choice: CombinationChoice,
): { ids: string[], fromUnion: boolean } {
  const picked: string[][] = []
  const skipped: string[][] = []
  for (const dimension of dimensions) {
    const value = choice[dimension.id]
    if (value === undefined)
      continue
    const pool = readPool(dimension, value)
    if (!pool)
      return { ids: [], fromUnion: false }
    if (value === SKIP)
      skipped.push(pool)
    else
      picked.push(pool)
  }

  const [source, ...rest] = [
    ...picked,
    ...skipped,
  ]
  if (!source)
    return { ids: [], fromUnion: false }
  const others = rest.map(pool => new Set(pool))
  return {
    ids: source.filter(id => others.every(pool => pool.has(id))),
    fromUnion: picked.length === 0,
  }
}

/**
 * The tracks a choice can still deal: the intersection of the picked categories' pools, where a
 * dimension left to chance contributes the union of its pools — "any category of this dimension",
 * so a track matching none of them still does not play. A choice with nothing in it, or naming a
 * category without a pool, yields no candidates.
 *
 * The result is in random order. It is reshuffled only when every contributing dimension was left
 * to chance — the one case without an already shuffled pool to take the order from.
 */
export function combinationCandidates(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
  choice: CombinationChoice,
): string[] {
  const { ids, fromUnion } = intersectChoice(poolReader(state), dimensions, choice)
  return fromUnion
    ? shuffle(ids)
    : ids
}

/**
 * The tile counters of the picker: for every category, how many tracks it would deal combined with
 * what is already selected in the **other** dimensions — and for every optional dimension, under
 * `skipToken(dimensionId)`, how many its "Random" tile would deal. The selection in a tile's own
 * dimension is ignored — picking the tile replaces it — and so is a dimension with nothing selected
 * yet. A `SKIP` selected elsewhere narrows like any other pick. Category ids key the rest, since a
 * category sits in at most one dimension of a set.
 */
export function getCountsGiven(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
  selection: CombinationChoice,
): Record<string, number> {
  const readPool = poolReader(state)
  const counts: Record<string, number> = {}
  for (const dimension of dimensions) {
    const others: CombinationChoice = {}
    for (const other of dimensions) {
      const value = selection[other.id]
      if (other.id !== dimension.id && value !== undefined)
        others[other.id] = value
    }
    const narrowing = Object.keys(others).length > 0
      ? new Set(intersectChoice(readPool, dimensions, others).ids)
      : null
    const countOf = (pool: string[] = []) => narrowing
      ? pool.filter(id => narrowing.has(id)).length
      : pool.length

    for (const category of dimension.categories)
      counts[category.id] = countOf(state.categoryPools[category.id])
    if (dimension.optional)
      counts[skipToken(dimension.id)] = countOf(readPool(dimension, SKIP))
  }
  return counts
}

export function pickFromCategories(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
  choice: CombinationChoice,
  context: CategoryPickContext = NO_SPACING,
): {
  trackId: string
  newState: CategoryPoolState
  /** Why this track won — diagnostics only; nothing is persisted or rendered from it yet. */
  selection: MinDistanceChoice<CategoryPoolTrack>
} {
  // The candidates are already in random order (see `combinationCandidates`): the engine takes the
  // first candidate the rules allow, so "first in a random order" is what keeps the pick uniform
  // among the tracks that are playable this round.
  const candidates: CategoryPoolTrack[] = combinationCandidates(state, dimensions, choice)
    .map(id => ({ id, fields: context.fieldsById[id] ?? {} }))
  const history = state.playedTrackIds.map(id => context.fieldsById[id] ?? {})

  // No candidate at all means an empty combination or an unknown category — reported by the engine.
  const selection = selectByMinDistance(candidates, history, context.minDistances)
  if (!selection)
    throw new Error(`Combination "${combinationKey(dimensions, choice)}" is exhausted`)

  const trackId = selection.track.id

  // Remove trackId from EVERY category's pool — the played track disappears from all categories.
  // Keep empty categories in the map so the UI can display them as disabled.
  const newCategoryPools: Record<string, string[]> = {}
  for (const [id, ids] of Object.entries(state.categoryPools))
    newCategoryPools[id] = ids.filter(currentId => currentId !== trackId)

  return {
    trackId,
    newState: {
      categoryPools: newCategoryPools,
      playedTrackIds: [...state.playedTrackIds, trackId],
      initialCounts: state.initialCounts,
    },
    selection,
  }
}

/**
 * A round needs one category from every dimension, so the game is over once no track sits in at
 * least one pool of each dimension — even while some pools still hold tracks. A dimension without
 * categories can never be satisfied, and no dimensions at all leave nothing to pick from.
 *
 * Optional dimensions change nothing here: leaving one to chance still draws from its pools, so a
 * track matching none of its categories is unplayable either way.
 */
export function isCategoryPoolExhausted(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
): boolean {
  const perDimension = dimensions.map(dimension =>
    new Set(dimension.categories.flatMap(category => state.categoryPools[category.id] ?? [])),
  )
  const [first, ...rest] = perDimension
  if (!first)
    return true
  for (const id of first) {
    if (rest.every(ids => ids.has(id)))
      return false
  }
  return true
}

/** Every dimension left to chance — a round played fully blind, which the limits do not apply to. */
export function isFullyBlind(dimensions: FrozenDimension[], choice: CombinationChoice): boolean {
  return dimensions.length > 0 && dimensions.every(dimension => choice[dimension.id] === SKIP)
}

/**
 * Every choice (one category or, in an optional dimension, `SKIP` per dimension) that can still deal
 * a track. Walks the dimensions narrowing the candidate set as it goes, so a branch with no common
 * track is dropped before the dimensions after it multiply it out. The fully blind choice is left
 * out: the limits never apply to it, so it must not count towards resetting `once` either.
 */
export function playableCombinations(
  state: CategoryPoolState,
  dimensions: FrozenDimension[],
): CombinationChoice[] {
  const readPool = poolReader(state)
  const combinations: CombinationChoice[] = []

  function walk(index: number, choice: CombinationChoice, candidates: Set<string> | null) {
    const dimension = dimensions.at(index)
    if (!dimension) {
      if (!isFullyBlind(dimensions, choice))
        combinations.push(choice)
      return
    }
    const values = dimension.optional
      ? [
          SKIP,
          ...dimension.categories.map(category => category.id),
        ]
      : dimension.categories.map(category => category.id)
    for (const value of values) {
      const pool = readPool(dimension, value) ?? []
      const narrowed = new Set(candidates
        ? pool.filter(id => candidates.has(id))
        : pool)
      if (narrowed.size > 0)
        walk(index + 1, { ...choice, [dimension.id]: value }, narrowed)
    }
  }

  if (dimensions.length > 0)
    walk(0, {}, null)
  return combinations
}

function keyOfTokens(tokens: string[]): string {
  return [...tokens].sort().join('+')
}

/**
 * Identifies a combination regardless of the order its categories were picked in — what the
 * `no-streak` and `once` limits compare. Tokens are the picked category ids and, for a dimension
 * left to chance, `skipToken(dimensionId)`, so `80s+*` and `80s+Drama` are different keys. A choice
 * without `SKIP` keys exactly as before optional dimensions existed, and a single category's key is
 * its bare id — the keys stored by games in progress keep working.
 */
export function combinationKey(dimensions: FrozenDimension[], choice: CombinationChoice): string {
  const tokens: string[] = []
  for (const dimension of dimensions) {
    const value = choice[dimension.id]
    if (value !== undefined) {
      tokens.push(value === SKIP
        ? skipToken(dimension.id)
        : value)
    }
  }
  return keyOfTokens(tokens)
}

/** `combinationKey` of a stored round, which keeps its choice as `categoryIds` + `skippedDimensionIds`. */
export function roundCombinationKey(categoryIds: string[], skippedDimensionIds: string[] = []): string {
  return keyOfTokens([
    ...categoryIds,
    ...skippedDimensionIds.map(skipToken),
  ])
}

/**
 * What a round of this choice is worth: `basePoints × Π multiplier`, where a dimension left to
 * chance brings its `skipMultiplier` — a stake known when picking, whatever track comes up. Rounded
 * only once at the end so fractional multipliers do not compound rounding errors. A dimension
 * without a pick, or a category its dimension does not hold, is a caller bug — the choice comes off
 * the same frozen dimensions — so it throws rather than score ×1.
 */
export function combinationPoints(
  basePoints: number,
  dimensions: FrozenDimension[],
  choice: CombinationChoice,
): number {
  let points = basePoints
  for (const dimension of dimensions) {
    const value = choice[dimension.id]
    if (value === undefined)
      throw new Error(`Dimension "${dimension.name}" has no pick`)
    if (value === SKIP) {
      points *= dimension.skipMultiplier
      continue
    }
    const category = dimension.categories.find(c => c.id === value)
    if (!category)
      throw new Error(`Category "${value}" is not in dimension "${dimension.name}"`)
    points *= category.multiplier
  }
  return Math.round(points)
}
