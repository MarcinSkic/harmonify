import type { CategoryPoolState, FieldMinDistance, GameResult, LocalGame, LocalGameGameMode, LocalGameSettings, RoundResult, Track } from '@/db/schemas'
import type { FieldBag } from '@/lib/categoryPredicate'
import type { CombinationChoice, DimensionWithCategories } from '@/pages/local/engine/categoryPool'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import type { LocalGuessLevel } from '@/types'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { db } from '@/db'
import { gameResultSchema } from '@/db/schemas'
import { matchesCategory } from '@/lib/categoryPredicate'
import { blockedCombinationKeys, recordOnceUsage } from '@/pages/local/engine/categoryLimits'
import {
  choiceFromCategoryIds,
  combinationCandidates,
  combinationKey,
  combinationPoints,
  createCategoryPool,
  freezeDimensions,
  getCountsGiven,
  isCategoryPoolExhausted,
  isFullyBlind,
  pickFromCategories,
  playableCombinations,
  SKIP,
  skipToken,
} from '@/pages/local/engine/categoryPool'
import { describeFrozenTrack, findFrozenTracks } from '@/pages/local/engine/frozenTrackSearch'
import { toDisplayTrack } from '@/pages/local/engine/navidromeTrack'
import { createPool, isExhausted, pickRandom } from '@/pages/local/engine/trackPool'
import { useCategoriesStore } from '@/stores'

/** `candidates` are human-readable labels (title — artist — album), not identifiers. */
export interface AmbiguousResult { type: 'ambiguous', candidates: string[] }

/**
 * Why a category or a combination cannot be played right now: `no-tracks` — nothing left in it
 * (given the other picks); `limit` — the category limit blocks the combination for the current team.
 */
export type PickBlockReason = 'no-tracks' | 'limit'

export interface PickerCategory {
  id: string
  displayName: string
  description?: string
  multiplier: number
  /** Tracks left for this category combined with the selection in the other dimensions. */
  count: number
  /** Tracks left in this category alone, ignoring the selection in the other dimensions. */
  unfilteredCount: number
  /** Some other dimension has a pick, so `count` may be narrower than `unfilteredCount`. */
  narrowed: boolean
  initialCount: number
  /** What the round is worth if this category completes the selection; absent while it would not. */
  points?: number
  selected: boolean
  disabledReason: PickBlockReason | null
}

/** The "Random" tile of an optional dimension — counted and limited like a category tile. */
export interface PickerRandomTile {
  /** Tracks any category of the dimension would deal, combined with the selection elsewhere. */
  count: number
  /** The same, ignoring the selection in the other dimensions. */
  unfilteredCount: number
  narrowed: boolean
  initialCount: number
  /** What leaving the dimension to chance multiplies the round by. */
  skipMultiplier: number
  /** What the round is worth if this tile completes the selection; absent while it would not. */
  points?: number
  selected: boolean
  disabledReason: PickBlockReason | null
}

export interface PickerDimension {
  id: string
  name: string
  optional: boolean
  /** Present exactly when the dimension is optional. */
  random?: PickerRandomTile
  categories: PickerCategory[]
}

function computeResult(
  points: number,
  gameMode: LocalGameGameMode,
  isCurrentTeam: boolean,
  categoryPoints?: number,
  standardPoints?: number,
): LocalGuessLevel {
  if (points === 0)
    return 'none'
  if (gameMode === 'random') {
    if (standardPoints !== undefined && points < standardPoints)
      return 'artist'
    return 'full'
  }
  if (categoryPoints !== undefined && points >= categoryPoints)
    return 'full'
  if (!isCurrentTeam && categoryPoints !== undefined && points >= categoryPoints / 2)
    return 'takeover'
  return 'artist'
}

export const useLocalGameStore = defineStore('localGame', () => {
  const categoriesStore = useCategoriesStore()

  const game = ref<LocalGame | null>(null)
  const currentTrack = ref<Track | null>(null)
  const previousTeams = ref<LocalGame['teams']>([])
  /**
   * The pick so far in each dimension (dimension id → category id, or `SKIP` for "Random"). Lives
   * only in memory: a half-made pick is not worth resuming, and a reload simply starts it over.
   */
  const pickerSelection = ref<CombinationChoice>({})

  const isGameInProgress = computed(() =>
    game.value !== null && game.value.status !== 'finished',
  )

  const sortedTeams = computed(() => {
    if (!game.value)
      return []
    return [...game.value.teams].sort((a, b) => b.score - a.score)
  })

  const dimensions = computed(() => game.value?.dimensions ?? [])

  function _isCategoryPoolExhausted(g: LocalGame): boolean {
    return !g.categoryPoolState || isCategoryPoolExhausted(g.categoryPoolState, g.dimensions ?? [])
  }

  const canAdvanceRound = computed(() => {
    if (!game.value)
      return false
    const g = game.value
    const poolExhausted = g.settings.gameMode === 'category'
      ? _isCategoryPoolExhausted(g)
      : isExhausted(g.trackPoolState)
    if (poolExhausted)
      return false
    if (g.settings.maxRounds !== null && g.currentRound >= g.settings.maxRounds)
      return false
    return true
  })

  function _playableKeys(state: CategoryPoolState): string[] {
    return playableCombinations(state, dimensions.value).map(choice => combinationKey(dimensions.value, choice))
  }

  const blockedKeysForCurrentTeam = computed((): Set<string> => {
    const g = game.value
    if (!g || g.settings.gameMode !== 'category' || !g.currentTeamId || !g.categoryPoolState)
      return new Set()
    const limit = g.settings.categoryLimit ?? 'none'
    return blockedCombinationKeys(
      limit,
      g.currentTeamId,
      g.rounds,
      g.categoryLimitUsedByTeams,
      // Only `once` needs them, and enumerating combinations is the costly part.
      limit === 'once'
        ? _playableKeys(g.categoryPoolState)
        : [],
    )
  })

  /**
   * The selection as a choice over every dimension — a category or `SKIP` in each — or `undefined`
   * while some dimension has neither.
   */
  function _completeCombination(selection: CombinationChoice): CombinationChoice | undefined {
    if (dimensions.value.length === 0)
      return undefined
    const choice: CombinationChoice = {}
    for (const dimension of dimensions.value) {
      const value = selection[dimension.id]
      if (value === undefined)
        return undefined
      choice[dimension.id] = value
    }
    return choice
  }

  /** A fully blind round is exempt from the limits: it is never blocked. */
  function _isLimitBlocked(choice: CombinationChoice): boolean {
    return !isFullyBlind(dimensions.value, choice)
      && blockedKeysForCurrentTeam.value.has(combinationKey(dimensions.value, choice))
  }

  function _blockReason(choice: CombinationChoice): PickBlockReason | null {
    const state = game.value?.categoryPoolState
    if (!state || combinationCandidates(state, dimensions.value, choice).length === 0)
      return 'no-tracks'
    if (_isLimitBlocked(choice))
      return 'limit'
    return null
  }

  const pickerDimensions = computed<PickerDimension[]>(() => {
    const g = game.value
    const state = g?.categoryPoolState
    if (!g || !state)
      return []
    const { initialCounts } = state
    const { basePoints } = g
    const selection = pickerSelection.value
    const counts = getCountsGiven(state, dimensions.value, selection)
    // With nothing picked yet the counts are already unfiltered — no need to intersect twice.
    const unfilteredCounts = Object.keys(selection).length > 0
      ? getCountsGiven(state, dimensions.value, {})
      : counts

    return dimensions.value.map((dimension) => {
      // Only a pick in another dimension narrows a tile; picking in its own would replace it.
      const narrowed = dimensions.value.some(other =>
        other.id !== dimension.id && selection[other.id] !== undefined,
      )

      /** What a tile picking `value` in this dimension shares with every other tile of the picker. */
      function tile(value: string, countKey: string) {
        const count = counts[countKey] ?? 0
        // The combination this tile would complete if the other dimensions are already picked —
        // only then can a per-combination limit say anything about it.
        const completed = _completeCombination({ ...selection, [dimension.id]: value })
        let disabledReason: PickBlockReason | null = count === 0
          ? 'no-tracks'
          : null
        if (!disabledReason && completed && _isLimitBlocked(completed))
          disabledReason = 'limit'
        return {
          count,
          unfilteredCount: unfilteredCounts[countKey] ?? count,
          narrowed,
          // Games started before Random tiles existed carry no initial count for them.
          initialCount: initialCounts[countKey] ?? count,
          points: completed && basePoints !== undefined
            ? combinationPoints(basePoints, dimensions.value, completed)
            : undefined,
          selected: selection[dimension.id] === value,
          disabledReason,
        }
      }

      return {
        id: dimension.id,
        name: dimension.name,
        optional: dimension.optional,
        random: dimension.optional
          ? {
              ...tile(SKIP, skipToken(dimension.id)),
              skipMultiplier: dimension.skipMultiplier,
            }
          : undefined,
        categories: dimension.categories.map((frozen) => {
          const category = categoriesStore.categories.find(c => c.id === frozen.id)
          return {
            id: frozen.id,
            // A category deleted from the library mid-game still plays from the frozen pool.
            displayName: category?.displayName ?? frozen.id,
            description: category?.description,
            multiplier: frozen.multiplier,
            ...tile(frozen.id, frozen.id),
          }
        }),
      }
    })
  })

  const selectedCombination = computed(() => _completeCombination(pickerSelection.value))

  /** What the selected combination is worth — for the "Play" button; `undefined` while incomplete. */
  const selectionPoints = computed<number | undefined>(() => {
    const choice = selectedCombination.value
    const basePoints = game.value?.basePoints
    if (!choice || basePoints === undefined)
      return undefined
    return combinationPoints(basePoints, dimensions.value, choice)
  })

  /** Why the selection cannot be played; `incomplete` while some dimension still has no pick. */
  const selectionBlockReason = computed<PickBlockReason | 'incomplete' | null>(() => {
    const choice = selectedCombination.value
    return choice
      ? _blockReason(choice)
      : 'incomplete'
  })

  /** "80s · ? · Unpopular" — in dimension order, a dimension left to chance shown as `?`. */
  function _combinationName(choice: CombinationChoice): string {
    return dimensions.value
      .flatMap((dimension) => {
        const value = choice[dimension.id]
        if (value === undefined)
          return []
        if (value === SKIP)
          return ['?']
        return [categoriesStore.categories.find(c => c.id === value)?.displayName ?? value]
      })
      .join(' · ')
  }

  /** Defined once the round has a combination — picked categories, dimensions left to chance, or both. */
  const currentCategoryInfo = computed<{ displayName: string, points?: number } | undefined>(() => {
    const g = game.value
    const ids = g?.currentCategoryIds ?? []
    const skipped = g?.currentSkippedDimensionIds ?? []
    if (!g || (ids.length === 0 && skipped.length === 0))
      return undefined
    const choice = choiceFromCategoryIds(dimensions.value, ids, skipped)
    return {
      displayName: _combinationName(choice),
      points: g.basePoints === undefined
        ? undefined
        : combinationPoints(g.basePoints, dimensions.value, choice),
    }
  })

  const currentTrackMatchingCategories = computed<Array<{ displayName: string }>>(() => {
    const track = currentTrack.value
    const g = game.value
    if (!track || !g?.categoryPoolState)
      return []
    if (!g.settings.showTrackCategories)
      return []

    const currentIds = new Set(g.currentCategoryIds ?? [])
    // Games frozen before Phase 2 carry no `fields`: they are read straight out of Dexie, so the
    // schema default never fires. Such a game simply matches nothing here.
    const fields = g.navidromeTracks?.[track.id]?.fields ?? {}

    const result: Array<{ displayName: string }> = []
    for (const { id } of dimensions.value.flatMap(dimension => dimension.categories)) {
      if (currentIds.has(id))
        continue
      const category = categoriesStore.categories.find(c => c.id === id)
      if (category && matchesCategory(fields, category.match))
        result.push({ displayName: category.displayName })
    }
    return result
  })

  const currentTeam = computed(() => {
    const id = game.value?.currentTeamId
    if (!id)
      return undefined
    return game.value?.teams.find(t => t.id === id)
  })

  const lastRoundTeamScores = computed(() => {
    const rounds = game.value?.rounds
    return rounds?.[rounds.length - 1]?.teamScores ?? []
  })

  function getNextEnabledTeamId(fromId: string | undefined): string | undefined {
    if (!game.value)
      return undefined
    const enabled = game.value.teams.filter(t => !t.disabled)
    if (enabled.length === 0)
      return undefined
    const idx = fromId
      ? enabled.findIndex(t => t.id === fromId)
      : -1
    if (idx === -1)
      return enabled[0].id
    return enabled[(idx + 1) % enabled.length].id
  }

  async function _persist() {
    if (!game.value)
      return
    // Deep-unwrap Vue reactivity to avoid DataCloneError from IndexedDB
    await db.localGames.put(JSON.parse(JSON.stringify(game.value)) as LocalGame)
  }

  function _loadTrack(trackId: string) {
    // The frozen pool is the only source of round tracks. Pre-v5 games sourced from the old library
    // carry no `navidromeTracks`, so they no longer resume onto a track — accepted when `/local`
    // became Navidrome-only (Phase 5).
    const t = game.value?.navidromeTracks?.[trackId]
    currentTrack.value = t
      ? toDisplayTrack(t)
      : null
  }

  async function createNavidromeGame(
    teams: { name: string }[],
    settings: LocalGameSettings,
    sources: NavidromeGameSourceRef[],
    sourceDimensions: DimensionWithCategories[],
    basePoints: number,
    pool: FrozenNavidromeTrack[],
    minDistances: FieldMinDistance[],
  ): Promise<string> {
    // The pool is handed over by the setup view rather than materialized again here: the view already
    // ran `applyValuesLimitations` on it (main plan §7), and a second, independent materialization
    // could disagree with it — a different random cut, or a source that changed between the two
    // fetches — leaving the round count shown on setup out of sync with what actually gets played.
    // The setup view's own `poolPending` gate is what guarantees this pool is fresh, not a second
    // fetch here, and skipping that fetch also halves the Navidrome requests per game start.
    const navidromeTracks = Object.fromEntries(pool.map(t => [t.id, t]))

    const isCategory = settings.gameMode === 'category'
    const trackPoolState = createPool(isCategory
      ? []
      : pool.map(t => t.id))

    let categoryPoolState: CategoryPoolState | undefined
    const frozenDimensions = isCategory
      ? freezeDimensions(sourceDimensions)
      : undefined
    if (frozenDimensions) {
      categoryPoolState = createCategoryPool(pool, sourceDimensions.flatMap(dimension => dimension.categories))
      // The setup screen gates on the coverage report's `playable` computed from this very pool, but
      // this stays as a defense against a caller that skips that gate: an unplayable pool here must
      // not drop the host into a game that `startRound` can never advance.
      if (isCategoryPoolExhausted(categoryPoolState, frozenDimensions))
        throw new Error('No track in the selected sources matches a category in every dimension')
      // The unnarrowed counts at start are the initial counts — for the categories the same numbers
      // `createCategoryPool` wrote, plus each optional dimension's Random tile, whose union of pools
      // cannot be derived from its categories' counts later (a track may sit in several of them).
      categoryPoolState = {
        ...categoryPoolState,
        initialCounts: {
          ...categoryPoolState.initialCounts,
          ...getCountsGiven(categoryPoolState, frozenDimensions, {}),
        },
      }
    }

    const id = crypto.randomUUID()

    const createdTeams = teams.map(t => ({
      id: crypto.randomUUID(),
      name: t.name,
      score: 0,
      roundScores: [],
      disabled: false,
    }))

    game.value = {
      id,
      createdAt: Date.now(),
      status: 'playing',
      teams: createdTeams,
      settings,
      currentRound: 0,
      trackPoolState,
      categoryPoolState,
      selectedPlaylistIds: [],
      currentTeamId: createdTeams[0]?.id,
      currentSkippedDimensionIds: [],
      roundPhase: 'playing',
      rounds: [],
      source: 'navidrome',
      navidromeTracks,
      navidromeSources: sources,
      // Frozen with the game for the same reason as the pool: the category set stays editable while
      // a match is running, and the running match must not change under it (decision F4.6).
      minDistances,
      // Frozen for the same reason: what a combination is worth must not change mid-match.
      dimensions: frozenDimensions,
      basePoints: isCategory
        ? basePoints
        : undefined,
    }
    pickerSelection.value = {}

    await _persist()
    return id
  }

  async function resumeGame(id: string): Promise<boolean> {
    const savedGame = await db.localGames.get(id)
    if (!savedGame)
      return false

    game.value = savedGame
    pickerSelection.value = {}

    if (savedGame.currentTrackId)
      _loadTrack(savedGame.currentTrackId)

    return true
  }

  async function findUnfinishedGame(): Promise<LocalGame | null> {
    const games = await db.localGames
      .where('status')
      .equals('playing')
      .sortBy('createdAt')

    return games.length > 0
      ? games.at(-1) ?? null
      : null
  }

  async function findAllUnfinishedGames(): Promise<LocalGame[]> {
    const games = await db.localGames
      .where('status')
      .equals('playing')
      .sortBy('createdAt')
    return games.reverse()
  }

  async function startRound() {
    if (!game.value)
      return
    const g = game.value

    if (g.settings.gameMode === 'random') {
      if (isExhausted(g.trackPoolState))
        return

      const { trackId, newState } = pickRandom(g.trackPoolState)

      g.currentRound++
      g.trackPoolState = newState
      g.currentTrackId = trackId
      g.roundPhase = 'playing'

      _loadTrack(trackId)
    }
    else {
      if (_isCategoryPoolExhausted(g))
        return

      g.currentRound++
      g.currentTrackId = undefined
      g.currentCategoryIds = []
      g.currentSkippedDimensionIds = []
      currentTrack.value = null
      pickerSelection.value = {}
      g.roundPhase = 'pickingCategory'
    }

    await _persist()
  }

  /**
   * `null` takes the dimension's pick back; `SKIP` leaves the dimension to chance, which only an
   * optional dimension allows — in a mandatory one it is ignored, the previous pick standing.
   */
  function selectInDimension(dimensionId: string, categoryId: string | null) {
    if (categoryId === SKIP && !dimensions.value.find(d => d.id === dimensionId)?.optional)
      return
    const { [dimensionId]: _previous, ...rest } = pickerSelection.value
    pickerSelection.value = categoryId === null
      ? rest
      : { ...rest, [dimensionId]: categoryId }
  }

  function clearSelection() {
    pickerSelection.value = {}
  }

  /**
   * Deals a track for the selected combination. A no-op unless every dimension has a pick and the
   * combination is playable for the current team — the picker only offers "Play" in that state, so
   * this guards a stale click rather than reporting anything.
   */
  async function pickCombination() {
    const g = game.value
    if (!g || g.settings.gameMode !== 'category' || !g.categoryPoolState)
      return
    const choice = selectedCombination.value
    if (!choice || _blockReason(choice) !== null)
      return

    // Both halves of the context come off the frozen game. An id the game does not know maps to an
    // empty bag, which no rule constrains — that is how a game sourced from the local library, which
    // has no `navidromeTracks` at all, keeps playing exactly as before.
    const fieldsById: Record<string, FieldBag> = {}
    for (const [id, track] of Object.entries(g.navidromeTracks ?? {}))
      fieldsById[id] = track.fields ?? {}

    const { trackId, newState } = pickFromCategories(
      g.categoryPoolState,
      dimensions.value,
      choice,
      { fieldsById, minDistances: g.minDistances ?? [] },
    )

    g.categoryPoolState = newState
    g.currentTrackId = trackId
    g.currentCategoryIds = dimensions.value
      .map(dimension => choice[dimension.id])
      .filter(value => value !== SKIP)
    g.currentSkippedDimensionIds = dimensions.value
      .filter(dimension => choice[dimension.id] === SKIP)
      .map(dimension => dimension.id)
    g.roundPhase = 'playing'
    pickerSelection.value = {}

    // A fully blind round is exempt from the limits, so it uses nothing up under `once` either.
    if (g.settings.categoryLimit === 'once' && g.currentTeamId && !isFullyBlind(dimensions.value, choice)) {
      const usedByTeams = g.categoryLimitUsedByTeams ?? {}
      g.categoryLimitUsedByTeams = {
        ...usedByTeams,
        [g.currentTeamId]: recordOnceUsage(
          usedByTeams[g.currentTeamId] ?? [],
          combinationKey(dimensions.value, choice),
          _playableKeys(newState),
        ),
      }
    }

    _loadTrack(trackId)
    await _persist()
  }

  function _findTracksInPool(input: string): FrozenNavidromeTrack[] {
    return findFrozenTracks(Object.values(game.value?.navidromeTracks ?? {}), input)
  }

  function checkCheatQuery(input: string): 'available' | 'already-played' | 'not-found' | AmbiguousResult {
    const tracks = _findTracksInPool(input)
    if (tracks.length === 0)
      return 'not-found'
    if (tracks.length > 1) {
      return {
        type: 'ambiguous',
        candidates: tracks.map(describeFrozenTrack),
      }
    }
    const track = tracks[0]
    if (game.value?.categoryPoolState?.playedTrackIds.includes(track.id))
      return 'already-played'
    return 'available'
  }

  async function playSpecificTrack(input: string): Promise<'played' | 'already-played' | 'not-found' | AmbiguousResult> {
    if (!game.value || game.value.settings.gameMode !== 'category')
      return 'not-found'
    if (!game.value.categoryPoolState)
      return 'not-found'

    const tracks = _findTracksInPool(input)
    if (tracks.length === 0)
      return 'not-found'
    if (tracks.length > 1) {
      return {
        type: 'ambiguous',
        candidates: tracks.map(describeFrozenTrack),
      }
    }

    const track = tracks[0]
    const poolState = game.value.categoryPoolState
    const alreadyPlayed = poolState.playedTrackIds.includes(track.id)

    // The host forcing a track bypasses the minimum distance rules — that is what the escape hatch
    // is for — but the track still lands in `playedTrackIds`, so it occupies a round in the history
    // that every later pick measures its gaps against. Since the pick is resolved inside
    // `navidromeTracks`, the forced track brings its own field bag along, so later rounds do measure
    // their minimum distances against it (decision W4).

    // Remove this track from all category pools
    const newCategoryPools: Record<string, string[]> = {}
    for (const [id, ids] of Object.entries(poolState.categoryPools))
      newCategoryPools[id] = ids.filter(tid => tid !== track.id)

    game.value.categoryPoolState = {
      categoryPools: newCategoryPools,
      playedTrackIds: [...poolState.playedTrackIds, track.id],
      initialCounts: poolState.initialCounts,
    }
    game.value.currentTrackId = track.id
    game.value.currentCategoryIds = []
    game.value.currentSkippedDimensionIds = []
    game.value.roundPhase = 'playing'
    pickerSelection.value = {}

    _loadTrack(track.id)
    await _persist()
    return alreadyPlayed ? 'already-played' : 'played'
  }

  async function showAnswer() {
    if (!game.value)
      return

    game.value.roundPhase = 'scoring'
    await _persist()
  }

  async function submitScores(scores: Map<string, number>) {
    if (!game.value)
      return

    const g = game.value

    previousTeams.value = JSON.parse(JSON.stringify(g.teams)) as LocalGame['teams']

    for (const team of g.teams) {
      const roundScore = scores.get(team.id) ?? 0
      team.score += roundScore
      team.roundScores.push(roundScore)
    }

    if (currentTrack.value) {
      const round: RoundResult = {
        roundNumber: g.currentRound,
        trackId: currentTrack.value.id,
        trackSourceId: currentTrack.value.sourceId,
        trackName: currentTrack.value.name,
        trackArtists: [...currentTrack.value.artists],
        albumName: currentTrack.value.albumName,
        albumImageUrl: currentTrack.value.albumImageUrl,
        previewImageUrl: currentTrack.value.previewImageUrl,
        categoryIds: g.currentCategoryIds,
        skippedDimensionIds: [...g.currentSkippedDimensionIds],
        categoryName: currentCategoryInfo.value?.displayName,
        categoryPoints: currentCategoryInfo.value?.points,
        currentTeamId: g.currentTeamId,
        currentTeamName: g.teams.find(t => t.id === g.currentTeamId)?.name,
        teamScores: g.teams.map(team => ({
          teamId: team.id,
          teamName: team.name,
          points: scores.get(team.id) ?? 0,
          result: computeResult(
            scores.get(team.id) ?? 0,
            g.settings.gameMode,
            team.id === g.currentTeamId,
            currentCategoryInfo.value?.points,
            g.settings.standardPoints,
          ),
        })),
      }
      g.rounds.push(round)
    }

    await _persist()
  }

  async function showLeaderboard() {
    if (!game.value)
      return

    game.value.roundPhase = 'leaderboard'
    await _persist()
  }

  async function nextRound() {
    if (!game.value)
      return

    if (!canAdvanceRound.value) {
      await finishGame()
      return
    }

    game.value.currentTeamId = getNextEnabledTeamId(game.value.currentTeamId)
    game.value.takeoverTeamId = undefined

    await startRound()
  }

  async function setCurrentTeam(teamId: string) {
    if (!game.value)
      return
    const team = game.value.teams.find(t => t.id === teamId)
    if (!team || team.disabled)
      return
    game.value.currentTeamId = teamId
    await _persist()
  }

  async function setTakeoverTeam(teamId: string) {
    if (!game.value)
      return
    game.value.takeoverTeamId = teamId
    await _persist()
  }

  async function toggleTeamDisabled(teamId: string) {
    if (!game.value)
      return
    const team = game.value.teams.find(t => t.id === teamId)
    if (!team)
      return
    team.disabled = !team.disabled
    if (team.disabled && game.value.currentTeamId === teamId)
      game.value.currentTeamId = getNextEnabledTeamId(teamId)
    await _persist()
  }

  async function finishGame() {
    if (!game.value)
      return

    game.value.status = 'finished'
    game.value.currentTrackId = undefined
    currentTrack.value = null
    await _persist()

    if (game.value.settings.saveGame) {
      const selectedPlaylists = game.value.source === 'navidrome'
        ? (game.value.navidromeSources ?? []).map(s => ({ id: s.id, name: s.name, imageUrl: s.imageUrl }))
        : (await db.playlists.bulkGet(game.value.selectedPlaylistIds))
            .filter((p): p is NonNullable<typeof p> => p != null)
            .map(p => ({ id: p.id, name: p.name, imageUrl: p.imageUrl }))

      const gameResult: GameResult = {
        id: game.value.id,
        createdAt: game.value.createdAt,
        finishedAt: Date.now(),
        gameMode: game.value.settings.gameMode,
        teams: game.value.teams.map(t => ({
          id: t.id,
          name: t.name,
          totalScore: t.score,
        })),
        rounds: JSON.parse(JSON.stringify(game.value.rounds)) as RoundResult[],
        selectedPlaylists,
      }
      await db.gameResults.put(gameResult)
    }
  }

  async function addTeam(name: string) {
    if (!game.value)
      return

    const existingRoundCount = game.value.teams[0]?.roundScores.length ?? 0

    const newTeam = {
      id: crypto.randomUUID(),
      name: name.trim() || `Team ${game.value.teams.length + 1}`,
      score: 0,
      roundScores: Array.from<number>({ length: existingRoundCount }).fill(0),
      disabled: false,
    }

    game.value.teams.push(newTeam)
    await _persist()
  }

  function clearGame() {
    game.value = null
    currentTrack.value = null
    pickerSelection.value = {}
  }

  async function deleteGame(id: string) {
    await db.localGames.delete(id)
    if (game.value?.id === id)
      clearGame()
  }

  async function findAllGameResults(): Promise<GameResult[]> {
    return db.gameResults.orderBy('finishedAt').reverse().toArray()
  }

  async function deleteGameResult(id: string): Promise<void> {
    await db.gameResults.delete(id)
  }

  function exportGameResult(result: GameResult): void {
    const json = JSON.stringify(result, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `harmonify-result-${result.finishedAt}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importGameResult(file: File): Promise<void> {
    const text = await file.text()
    const json = JSON.parse(text)
    const result = gameResultSchema.parse(json)
    await db.gameResults.put(result)
  }

  return {
    game,
    currentTrack,
    previousTeams,
    isGameInProgress,
    sortedTeams,
    canAdvanceRound,
    pickerSelection,
    pickerDimensions,
    selectionPoints,
    selectionBlockReason,
    currentCategoryInfo,
    currentTrackMatchingCategories,
    currentTeam,
    lastRoundTeamScores,
    createNavidromeGame,
    resumeGame,
    findUnfinishedGame,
    findAllUnfinishedGames,
    startRound,
    selectInDimension,
    clearSelection,
    pickCombination,
    checkCheatQuery,
    playSpecificTrack,
    showAnswer,
    submitScores,
    showLeaderboard,
    nextRound,
    setCurrentTeam,
    setTakeoverTeam,
    toggleTeamDisabled,
    addTeam,
    finishGame,
    clearGame,
    deleteGame,
    findAllGameResults,
    deleteGameResult,
    exportGameResult,
    importGameResult,
  }
})
