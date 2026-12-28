import type { RoundTrack } from './navidromeTrack'
import type { GameSetup } from './newGame'
import type { AmbiguousResult } from './trackLookup'
import type { LocalGame } from '@/db/schemas'
import type { LocalGuessLevel } from '@/engine'
import { defineStore, storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import {
  isCategoryPoolExhausted,
  isExhausted,
  markTrackPlayed,
  pickRandom,
  playCombination,
} from '@/engine'
import { gameRepository } from '@/repositories'
import { GameResultService } from '@/services'
import { useCategoryPickerStore } from './categoryPicker'
import { useCurrentGameStore } from './currentGame'
import { buildGameResult, buildRoundResult, toResultSources } from './gameResults'
import { toRoundTrack } from './navidromeTrack'
import { buildNewGame } from './newGame'
import { describeRoundCombination, findOtherMatchingCategories } from './roundCategories'
import { useTeamsStore } from './teams'
import { findTrackByText } from './trackLookup'

/** Leads the game from start to finish: the other stores hold its parts, this one says what comes next. */
export const useGameFlowStore = defineStore('gameFlow', () => {
  const currentGameStore = useCurrentGameStore()
  const { game } = storeToRefs(currentGameStore)
  const teamsStore = useTeamsStore()
  const categoryPickerStore = useCategoryPickerStore()

  const currentTrack = ref<RoundTrack | null>(null)
  const previousTeams = ref<LocalGame['teams']>([])

  /** Counts the changes of which game is the current one, so a slow `resumeGame` can tell it is out of date. */
  let gameChanges = 0

  /** The game's sources in the shape a saved result keeps them in. */
  const selectedPlaylists = computed(() => game.value
    ? toResultSources(game.value)
    : [],
  )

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

  /** Defined once the round has a combination — picked categories, dimensions left to chance, or both. */
  const currentCategoryInfo = computed(() => game.value
    ? describeRoundCombination(game.value)
    : undefined,
  )

  const currentTrackMatchingCategories = computed(() => {
    const track = currentTrack.value
    const g = game.value
    if (!track || !g?.settings.showTrackCategories)
      return []
    // `currentTrack` may still be the previous game's: neither `createNavidromeGame` nor `resumeGame`
    // (for a round at the picker) clears it.
    return findOtherMatchingCategories(g, track.id)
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

  /**
   * Moves the round to `phase`, puts `trackId` on when the phase starts with a track, and saves the
   * game. The only place where a round changes its phase, so whoever has to hear of it can be told here.
   */
  async function _enterPhase(phase: LocalGame['roundPhase'], trackId?: string) {
    if (!game.value)
      return

    game.value.roundPhase = phase
    if (trackId !== undefined)
      _loadTrack(trackId)
    await currentGameStore.persist()
  }

  async function createNavidromeGame(setup: GameSetup): Promise<string> {
    const newGame = buildNewGame(setup)

    gameChanges++
    game.value = newGame
    categoryPickerStore.clearSelection()

    await currentGameStore.persist()
    return newGame.id
  }

  /**
   * `false` when there is no such game. `'superseded'` when the current game was cleared, or
   * another one took its place, before the answer came: nothing is then changed, whether the game
   * exists or not.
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
      await _enterPhase('playing', trackId)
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
      await _enterPhase('pickingCategory')
    }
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
    g.categoryLimitUsedByTeams = played.categoryLimitUsedByTeams
    categoryPickerStore.clearSelection()

    await _enterPhase('playing', played.trackId)
  }

  function checkCheatQuery(input: string): 'available' | 'already-played' | 'not-found' | AmbiguousResult {
    const found = findTrackByText(Object.values(game.value?.navidromeTracks ?? {}), input)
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

    const found = findTrackByText(Object.values(game.value.navidromeTracks), input)
    if ('failure' in found)
      return found.failure

    const { track } = found
    const poolState = game.value.categoryPoolState
    const alreadyPlayed = poolState.playedTrackIds.includes(track.id)

    game.value.categoryPoolState = markTrackPlayed(poolState, track.id)
    game.value.currentTrackId = track.id
    game.value.currentCategoryIds = []
    game.value.currentSkippedDimensionIds = []
    categoryPickerStore.clearSelection()

    await _enterPhase('playing', track.id)
    return alreadyPlayed ? 'already-played' : 'played'
  }

  async function showAnswer() {
    await _enterPhase('scoring')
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

    if (currentTrack.value)
      g.rounds.push(buildRoundResult(g, currentTrack.value, scores, answers))

    await currentGameStore.persist()
  }

  async function showLeaderboard() {
    await _enterPhase('leaderboard')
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
    const g = game.value
    if (!g)
      return

    g.status = 'finished'
    g.currentTrackId = undefined
    currentTrack.value = null
    await currentGameStore.persist()

    // `g`, because the player may have left the game while it was being saved.
    if (g.settings.saveGame)
      await GameResultService.saveGameResult(buildGameResult(g, Date.now()))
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
