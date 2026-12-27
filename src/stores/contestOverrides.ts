import type { Contest, ContestSettingsOverrides } from '@/db/schemas'
import { useStorage } from '@vueuse/core'
import { defineStore } from 'pinia'
import { LOCAL_STORAGE } from '@/consts'
import { contestSettingsOverridesSchema } from '@/db/schemas'
import { changedContestSettings, resolveContestSettings } from '@/lib/gameSettings'

type OverridesByContest = Record<string, ContestSettingsOverrides>

/** Never throws: what is broken is left out, and the other contests keep their overrides. */
function parseOverrides(raw: string): OverridesByContest {
  let stored: unknown
  try {
    stored = JSON.parse(raw)
  }
  catch {
    return {}
  }
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored))
    return {}

  return Object.fromEntries(Object.entries(stored).flatMap(([contestId, entry]) => {
    const parsed = contestSettingsOverridesSchema.safeParse(entry)
    return parsed.success
      ? [
          [contestId, parsed.data],
        ]
      : []
  }))
}

/** What the player changed before a game in the settings of each contest, remembered in this browser. */
export const useContestOverridesStore = defineStore('contestOverrides', () => {
  const overrides = useStorage<OverridesByContest>(LOCAL_STORAGE.CONTEST_OVERRIDES, {}, undefined, {
    serializer: { read: parseOverrides, write: JSON.stringify },
  })

  /**
   * Without the overrides the contest has caught up with. Those stay stored on purpose: a contest
   * edited step by step may only pass through the player's value, which must not cost them the change.
   */
  function changesOf(contest: Contest): ContestSettingsOverrides {
    return changedContestSettings(overrides.value[contest.id] ?? {}, resolveContestSettings(contest.settings))
  }

  function reset(contestId: string) {
    const { [contestId]: _, ...others } = overrides.value
    overrides.value = others
  }

  /** A setting put back to the contest's own value stops being an override. */
  function change(contest: Contest, patch: ContestSettingsOverrides) {
    const changes = changedContestSettings(
      {
        ...changesOf(contest),
        ...patch,
      },
      resolveContestSettings(contest.settings),
    )
    if (Object.keys(changes).length === 0)
      reset(contest.id)
    else
      overrides.value = { ...overrides.value, [contest.id]: changes }
  }

  return { overrides, changesOf, change, reset }
})
