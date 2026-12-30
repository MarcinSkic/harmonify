import type { ContestSettings, ContestSettingsOverrides, LocalGameSettings } from '@/db/schemas'
import { contestSettingsSchema } from '@/db/schemas'

// The app's defaults for a local game, and the layers on top of them: what the contest overrides,
// then what the player overrides. A layer names only what it changes, the rest comes from below it.

const CONTEST_SETTING_KEYS = contestSettingsSchema.keyof().options

/** A function rather than a constant, so that no two callers share the range array. */
function defaultContestSettings(): ContestSettings {
  return {
    maxRounds: null,
    trackDuration: 20,
    categoryLimit: 'none',
    trackStartMode: 'random',
    randomStartRange: [10, 90],
    overridePlaybackRange: false,
    partialPoints: 2,
    breakDurationBetweenRounds: 3,
    showTrackCategories: true,
  }
}

/** Everything but `saveGame`, whose default is the user's own preference (the `settings` store). */
export function defaultLocalGameSettings(): Omit<LocalGameSettings, 'saveGame'> {
  return {
    ...defaultContestSettings(),
    gameMode: 'random',
    hostSeesAnswer: false,
    standardPoints: 10,
  }
}

/** On top of those, for a game started in a room. */
export const DEFAULT_ROOM_GAME_SETTINGS = {
  answersOnDevices: true,
  outOfTurnPercent: 25,
} satisfies Partial<LocalGameSettings>

function copySetting<TKey extends keyof ContestSettings>(from: ContestSettingsOverrides, to: ContestSettingsOverrides, key: TKey): void {
  to[key] = from[key]
}

/** A copy of the contest settings present in `settings` and let through by `isKept`. */
function pickContestSettings(
  settings: ContestSettingsOverrides,
  isKept: (key: keyof ContestSettings) => boolean = () => true,
): ContestSettingsOverrides {
  const picked: ContestSettingsOverrides = {}
  for (const key of CONTEST_SETTING_KEYS) {
    if (settings[key] !== undefined && isKept(key))
      copySetting(settings, picked, key)
  }
  if (picked.randomStartRange)
    picked.randomStartRange = [...picked.randomStartRange]
  return picked
}

/**
 * The app's defaults with the given layers on top, a later one winning. A key that is `undefined`
 * counts as missing; `maxRounds: null` is a value (no limit).
 */
export function resolveContestSettings(...layers: Array<ContestSettingsOverrides | undefined>): ContestSettings {
  return layers.reduce<ContestSettings>(
    (resolved, layer) => ({
      ...resolved,
      ...pickContestSettings(layer ?? {}),
    }),
    defaultContestSettings(),
  )
}

function isSameValue(a: unknown, b: unknown): boolean {
  return Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((item, index) => item === b[index])
    : a === b
}

/** Only the contest settings that differ from `base`; other keys of a whole game's settings are left out. */
export function changedContestSettings(settings: ContestSettingsOverrides, base: ContestSettings): ContestSettingsOverrides {
  return pickContestSettings(settings, key => !isSameValue(settings[key], base[key]))
}

/** What a contest stores: only what differs from the app's defaults, `undefined` when nothing does. */
export function sparseContestSettings(settings: ContestSettingsOverrides | undefined): ContestSettingsOverrides | undefined {
  const changed = changedContestSettings(settings ?? {}, defaultContestSettings())
  return Object.keys(changed).length > 0
    ? changed
    : undefined
}
