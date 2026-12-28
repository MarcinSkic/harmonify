import type { CategoryGameState, CombinationChoice, PickBlockReason } from '@/engine'
import { defineStore, storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import {
  blockedKeysOfCurrentTeam,
  combinationPoints,
  completeChoice,
  getCountsGiven,
  isLimitBlocked,
  pickBlockReason,
  SKIP,
  skipToken,
} from '@/engine'
import { useCurrentGameStore } from './currentGame'

export interface PickerCategory {
  id: string
  displayName: string
  description?: string
  multiplier: number
  /** Tracks left for this category combined with the selection in the other dimensions. */
  count: number
  /** Tracks left in this category alone, ignoring the selection in the other dimensions. */
  unfilteredCount: number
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

export const useCategoryPickerStore = defineStore('categoryPicker', () => {
  const { game } = storeToRefs(useCurrentGameStore())

  /**
   * The pick so far in each dimension (dimension id → category id, or `SKIP` for "Random"). Lives
   * only in memory: a half-made pick is not worth resuming, and a reload simply starts it over.
   */
  const pickerSelection = ref<CombinationChoice>({})

  const dimensions = computed(() => game.value?.dimensions ?? [])

  /** The game as the engine's picking rules see it; `null` outside a category game. */
  const categoryGameState = computed<CategoryGameState | null>(() => {
    const g = game.value
    if (!g || g.settings.gameMode !== 'category' || !g.categoryPoolState)
      return null
    return {
      dimensions: dimensions.value,
      categoryPoolState: g.categoryPoolState,
      minDistances: g.minDistances,
      categoryLimit: g.settings.categoryLimit,
      categoryLimitUsedByTeams: g.categoryLimitUsedByTeams,
      currentTeamId: g.currentTeamId,
      rounds: g.rounds,
    }
  })

  /** Kept in a computed: the picker asks about every tile, and working the keys out is costly. */
  const blockedKeys = computed(() =>
    categoryGameState.value
      ? blockedKeysOfCurrentTeam(categoryGameState.value)
      : new Set<string>(),
  )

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
      /** What a tile picking `value` in this dimension shares with every other tile of the picker. */
      function tile(value: string, countKey: string) {
        const count = counts[countKey] ?? 0
        // The combination this tile would complete if the other dimensions are already picked —
        // only then can a per-combination limit say anything about it.
        const completed = completeChoice(dimensions.value, { ...selection, [dimension.id]: value })
        let disabledReason: PickBlockReason | null = count === 0
          ? 'no-tracks'
          : null
        if (!disabledReason && completed && isLimitBlocked(dimensions.value, completed, blockedKeys.value))
          disabledReason = 'limit'
        return {
          count,
          unfilteredCount: unfilteredCounts[countKey] ?? count,
          initialCount: initialCounts[countKey],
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
        categories: dimension.categories.map(category => ({
          id: category.id,
          displayName: category.displayName,
          description: category.description,
          multiplier: category.multiplier,
          ...tile(category.id, category.id),
        })),
      }
    })
  })

  const selectedCombination = computed(() => completeChoice(dimensions.value, pickerSelection.value))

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
    if (!choice)
      return 'incomplete'
    return categoryGameState.value
      ? pickBlockReason(categoryGameState.value, choice, blockedKeys.value)
      : 'no-tracks'
  })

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

  return {
    categoryGameState,
    pickerSelection,
    pickerDimensions,
    selectionPoints,
    selectionBlockReason,
    selectInDimension,
    clearSelection,
  }
})
