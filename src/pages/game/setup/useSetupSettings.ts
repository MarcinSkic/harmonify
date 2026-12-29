import type { ContestSettings, ContestSettingsOverrides, LocalGameSettings } from '@/db/schemas'
import { computed, reactive, ref } from 'vue'
import { contestSettingsSchema } from '@/db/schemas'
import { DEFAULT_ROOM_GAME_SETTINGS, defaultLocalGameSettings, resolveContestSettings } from '@/lib/gameSettings'
import { useContestOverridesStore, useContestsStore, useSettingsStore } from '@/stores'

/** The settings a contest never carries, always the form's own. */
export type HostSettings = Omit<LocalGameSettings, keyof ContestSettings>

/**
 * The settings of the game being set up. With a contest picked in category mode they are the
 * contest's, under the player's changes to it; otherwise the form's own, which no contest touches.
 */
export function useSetupSettings(inRoom = false) {
  const contestsStore = useContestsStore()
  const overridesStore = useContestOverridesStore()

  const own = reactive<LocalGameSettings>({
    ...defaultLocalGameSettings(),
    ...inRoom
      ? DEFAULT_ROOM_GAME_SETTINGS
      : {},
    saveGame: useSettingsStore().defaultSaveGame,
  })
  const contestId = ref<string | null>(null)

  const selectedContest = computed(() =>
    contestId.value
      ? contestsStore.contests.find(contest => contest.id === contestId.value)
      : undefined,
  )
  const contestInEffect = computed(() =>
    own.gameMode === 'category'
      ? selectedContest.value
      : undefined,
  )
  const changes = computed(() =>
    contestInEffect.value
      ? overridesStore.changesOf(contestInEffect.value)
      : {},
  )

  /** A plain object, sharing nothing with the form or the contest. */
  const settings = computed<LocalGameSettings>(() => {
    const { outOfTurnPercent, ...rest } = own
    return {
      ...rest,
      // Aloud it is half, as in a local game, and a random game has no points out of turn.
      ...own.answersOnDevices && own.gameMode === 'category'
        ? { outOfTurnPercent }
        : {},
      ...contestInEffect.value
        ? resolveContestSettings(contestInEffect.value.settings, changes.value)
        : resolveContestSettings(own),
    }
  })

  /** Only those on the screen: the range is hidden, and does nothing, unless the start is random. */
  const changedSettings = computed(() =>
    contestSettingsSchema.keyof().options.filter(key =>
      key in changes.value && (key !== 'randomStartRange' || settings.value.trackStartMode === 'random'),
    ),
  )

  function change(patch: ContestSettingsOverrides) {
    if (contestInEffect.value)
      overridesStore.change(contestInEffect.value, patch)
    else
      Object.assign(own, patch)
  }

  function changeHostSettings(patch: Partial<HostSettings>) {
    Object.assign(own, patch)
  }

  function resetToContest() {
    if (contestInEffect.value)
      overridesStore.reset(contestInEffect.value.id)
  }

  return {
    contestId,
    selectedContest,
    settings,
    changedSettings,
    change,
    changeHostSettings,
    resetToContest,
  }
}
