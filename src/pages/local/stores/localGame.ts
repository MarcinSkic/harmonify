import type { RoundTrack } from './navidromeTrack'
import type { GameResult, LocalGame, LocalGameSettings, RoundResult } from '@/db/schemas'
import type { CategoryDimension, CombinationChoice, FieldMinDistance, LocalGuessLevel } from '@/engine'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { defineStore, storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import {
  choiceFromCategoryIds,
  classifyScore,
  combinationPoints,
  createPool,
  describeFrozenTrack,
  findFrozenTracks,
  isCategoryPoolExhausted,
  isExhausted,
  markTrackPlayed,
  matchesCategory,
  pickRandom,
  playCombination,
  SKIP,
  startCategoryGame,
} from '@/engine'
import { gameRepository } from '@/repositories'
import { GameResultService } from '@/services'
import { useCategoryPickerStore } from './categoryPicker'
import { useCurrentGameStore } from './currentGame'
import { toRoundTrack } from './navidromeTrack'
import { useTeamsStore } from './teams'

/** `candidates` are human-readable labels (title — artist — album), not identifiers. */
export interface AmbiguousResult { type: 'ambiguous', candidates: string[] }

export const useLocalGameStore = defineStore('localGame', () => {
  const currentGameStore = useCurrentGameStore()
  const { game } = storeToRefs(currentGameStore)
  const teamsStore = useTeamsStore()
  const categoryPickerStore = useCategoryPickerStore()

  const currentTrack = ref<RoundTrack | null>(null)
  const previousTeams = ref<LocalGame['teams']>([])

  /** Counts the changes of which game the store holds, so a slow `resumeGame` can tell it is out of date. */
  let gameChanges = 0

  /** The game's sources in the shape a saved result keeps them in. */
  const selectedPlaylists = computed<GameResult['selectedPlaylists']>(() =>
    (game.value?.navidromeSources ?? []).map(s => ({ id: s.id, name: s.name, coverArt: s.coverArt })),
  )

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

  /** "80s · ? · Unpopular" — in dimension order, a dimension left to chance shown as `?`. */
  function _combinationName(choice: CombinationChoice): string {
    return dimensions.value
      .flatMap((dimension) => {
        const value = choice[dimension.id]
        if (value === SKIP)
          return ['?']
        return dimension.categories.filter(c => c.id === value).map(c => c.displayName)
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
    // `currentTrack` may still be the previous game's: neither `createNavidromeGame` nor `resumeGame`
    // (for a round at the picker) clears it.
    const fields = g.navidromeTracks[track.id]?.fields ?? {}

    return dimensions.value
      .flatMap(dimension => dimension.categories)
      .filter(category => !currentIds.has(category.id) && matchesCategory(fields, category.match))
      .map(({ displayName }) => ({ displayName }))
  })

  const lastRoundTeamScores = computed(() => {
    const rounds = game.value?.rounds
    return rounds?.[rounds.length - 1]?.teamScores ?? []
  })

  function _loadTrack(trackId: string) {
    // The frozen pool is the only source of round tracks.
    const t = game.value?.navidromeTracks[trackId]
    currentTrack.value = t
      ? toRoundTrack(t)
      : null
  }

  async function createNavidromeGame(
    teams: { name: string }[],
    settings: LocalGameSettings,
    sources: NavidromeGameSourceRef[],
    sourceDimensions: CategoryDimension[],
    basePoints: number,
    pool: FrozenNavidromeTrack[],
    minDistances: FieldMinDistance[],
  ): Promise<string> {
    // The pool is handed over by the setup view rather than materialized again here: the view already
    // ran `prepareGamePool` on it, and a second, independent materialization
    // could disagree with it — a different random cut, or a source that changed between the two
    // fetches — leaving the round count shown on setup out of sync with what actually gets played.
    // The setup view's own `poolPending` gate is what guarantees this pool is fresh, not a second
    // fetch here, and skipping that fetch also halves the Navidrome requests per game start.
    const navidromeTracks = Object.fromEntries(pool.map(t => [t.id, t]))

    const isCategory = settings.gameMode === 'category'
    const trackPoolState = createPool(
      isCategory
        ? []
        : pool.map(t => t.id),
      Math.random,
    )

    const categoryGame = isCategory
      ? startCategoryGame(pool, sourceDimensions, Math.random)
      : undefined

    const id = crypto.randomUUID()

    const createdTeams = teams.map(t => ({
      id: crypto.randomUUID(),
      name: t.name,
      score: 0,
      roundScores: [],
      disabled: false,
    }))

    gameChanges++
    game.value = {
      id,
      createdAt: Date.now(),
      status: 'playing',
      teams: createdTeams,
      settings,
      currentRound: 0,
      trackPoolState,
      categoryPoolState: categoryGame?.categoryPoolState,
      currentTeamId: createdTeams[0]?.id,
      currentSkippedDimensionIds: [],
      roundPhase: 'playing',
      rounds: [],
      navidromeTracks,
      navidromeSources: sources,
      // Frozen with the game for the same reason as the pool: the contest stays editable while
      // a match is running, and the running match must not change under it.
      minDistances,
      // Frozen for the same reason: neither the categories nor their worth may change mid-match.
      dimensions: categoryGame?.dimensions,
      basePoints: isCategory
        ? basePoints
        : undefined,
    }
    categoryPickerStore.clearSelection()

    await currentGameStore.persist()
    return id
  }

  /**
   * `false` when there is no such game. `'superseded'` when the store was cleared, or given another
   * game to hold, before the answer came: the store is then left alone, whether the game exists or not.
   */
  async function resumeGame(id: string): Promise<boolean | 'superseded'> {
    const change = ++gameChanges
    const savedGame = await gameRepository.get(id)
    if (change !== gameChanges)
      return 'superseded'
    if (!savedGame)
      return false

    game.value = savedGame
    categoryPickerStore.clearSelection()

    if (savedGame.currentTrackId)
      _loadTrack(savedGame.currentTrackId)

    return true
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
      categoryPickerStore.clearSelection()
      g.roundPhase = 'pickingCategory'
    }

    await currentGameStore.persist()
  }

  /**
   * Deals a track for the selected combination. A no-op unless every dimension has a pick and the
   * combination is playable for the current team — the picker only offers "Play" in that state, so
   * this guards a stale click rather than reporting anything.
   */
  async function pickCombination() {
    const g = game.value
    const { categoryGameState, pickerSelection } = categoryPickerStore
    if (!g || !categoryGameState)
      return
    const played = playCombination(categoryGameState, pickerSelection, g.navidromeTracks, Math.random)
    if (!played)
      return

    g.categoryPoolState = played.categoryPoolState
    g.currentTrackId = played.trackId
    g.currentCategoryIds = played.categoryIds
    g.currentSkippedDimensionIds = played.skippedDimensionIds
    g.roundPhase = 'playing'
    categoryPickerStore.clearSelection()
    g.categoryLimitUsedByTeams = played.categoryLimitUsedByTeams

    _loadTrack(played.trackId)
    await currentGameStore.persist()
  }

  /** The one track of the game the host's text means, or why there is no such track. */
  function _findTrackInPool(input: string): { track: FrozenNavidromeTrack } | { failure: 'not-found' | AmbiguousResult } {
    const tracks = findFrozenTracks(Object.values(game.value?.navidromeTracks ?? {}), input)
    if (tracks.length === 0)
      return { failure: 'not-found' }
    if (tracks.length > 1) {
      return {
        failure: {
          type: 'ambiguous',
          candidates: tracks.map(describeFrozenTrack),
        },
      }
    }
    return { track: tracks[0] }
  }

  function checkCheatQuery(input: string): 'available' | 'already-played' | 'not-found' | AmbiguousResult {
    const found = _findTrackInPool(input)
    if ('failure' in found)
      return found.failure
    if (game.value?.categoryPoolState?.playedTrackIds.includes(found.track.id))
      return 'already-played'
    return 'available'
  }

  async function playSpecificTrack(input: string): Promise<'played' | 'already-played' | 'not-found' | AmbiguousResult> {
    if (!game.value || game.value.settings.gameMode !== 'category')
      return 'not-found'
    if (!game.value.categoryPoolState)
      return 'not-found'

    const found = _findTrackInPool(input)
    if ('failure' in found)
      return found.failure

    const { track } = found
    const poolState = game.value.categoryPoolState
    const alreadyPlayed = poolState.playedTrackIds.includes(track.id)

    game.value.categoryPoolState = markTrackPlayed(poolState, track.id)
    game.value.currentTrackId = track.id
    game.value.currentCategoryIds = []
    game.value.currentSkippedDimensionIds = []
    game.value.roundPhase = 'playing'
    categoryPickerStore.clearSelection()

    _loadTrack(track.id)
    await currentGameStore.persist()
    return alreadyPlayed ? 'already-played' : 'played'
  }

  async function showAnswer() {
    if (!game.value)
      return

    game.value.roundPhase = 'scoring'
    await currentGameStore.persist()
  }

  /** `answers` holds what the host said each answer was; for a team without one the points decide. */
  async function submitScores(scores: Map<string, number>, answers: Map<string, LocalGuessLevel> = new Map()) {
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
        trackName: currentTrack.value.name,
        trackArtists: [...currentTrack.value.artists],
        albumName: currentTrack.value.albumName,
        coverArt: currentTrack.value.coverArt,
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
          result: classifyScore(
            scores.get(team.id) ?? 0,
            g.settings.gameMode === 'random'
              ? { mode: 'random', fullPoints: g.settings.standardPoints }
              : {
                  mode: 'category',
                  fullPoints: currentCategoryInfo.value?.points,
                  isCurrentTeam: team.id === g.currentTeamId,
                },
            answers.get(team.id),
          ),
        })),
      }
      g.rounds.push(round)
    }

    await currentGameStore.persist()
  }

  async function showLeaderboard() {
    if (!game.value)
      return

    game.value.roundPhase = 'leaderboard'
    await currentGameStore.persist()
  }

  async function nextRound() {
    if (!game.value)
      return

    if (!canAdvanceRound.value) {
      await finishGame()
      return
    }

    game.value.currentTeamId = teamsStore.getNextEnabledTeamId(game.value.currentTeamId)
    game.value.takeoverTeamId = undefined

    await startRound()
  }

  async function finishGame() {
    if (!game.value)
      return

    game.value.status = 'finished'
    game.value.currentTrackId = undefined
    currentTrack.value = null
    await currentGameStore.persist()

    if (game.value.settings.saveGame) {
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
        selectedPlaylists: selectedPlaylists.value,
      }
      await GameResultService.saveGameResult(gameResult)
    }
  }

  function clearGame() {
    gameChanges++
    game.value = null
    currentTrack.value = null
    categoryPickerStore.clearSelection()
  }

  return {
    currentTrack,
    previousTeams,
    selectedPlaylists,
    currentCategoryInfo,
    currentTrackMatchingCategories,
    lastRoundTeamScores,
    createNavidromeGame,
    resumeGame,
    startRound,
    pickCombination,
    checkCheatQuery,
    playSpecificTrack,
    showAnswer,
    submitScores,
    showLeaderboard,
    nextRound,
    finishGame,
    clearGame,
  }
})
