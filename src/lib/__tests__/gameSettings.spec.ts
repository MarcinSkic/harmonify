import type { ContestSettings } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import { contestSettingsSchema } from '@/db/schemas'
import { changedContestSettings, DEFAULT_ROOM_GAME_SETTINGS, defaultLocalGameSettings, resolveContestSettings, sparseContestSettings } from '../gameSettings'

const DEFAULTS: ContestSettings = {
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

describe('defaultLocalGameSettings', () => {
  it('gives the defaults of a new game, every time as a fresh copy', () => {
    const settings = defaultLocalGameSettings()
    expect(settings).toEqual({
      ...DEFAULTS,
      gameMode: 'random',
      hostSeesAnswer: false,
      standardPoints: 10,
    })

    settings.randomStartRange[0] = 50
    expect(defaultLocalGameSettings().randomStartRange).toEqual([10, 90])
  })
})

describe('resolveContestSettings', () => {
  it('gives valid defaults when the contest has no settings', () => {
    expect(resolveContestSettings(undefined)).toStrictEqual(DEFAULTS)
    expect(contestSettingsSchema.parse(DEFAULTS)).toEqual(DEFAULTS)
  })

  it('lays the contest over the defaults and the player over the contest', () => {
    const contest = { maxRounds: 10, trackDuration: 15, partialPoints: 5 }

    expect(resolveContestSettings(contest)).toStrictEqual({
      ...DEFAULTS,
      ...contest,
    })
    // `null` lifts the limit of the contest, `undefined` changes nothing.
    expect(resolveContestSettings(contest, { maxRounds: null, partialPoints: 0, trackDuration: undefined })).toStrictEqual({
      ...DEFAULTS,
      maxRounds: null,
      trackDuration: 15,
      partialPoints: 0,
    })
  })

  it('does not share the range with the layer it came from', () => {
    const contest: Partial<ContestSettings> = {
      randomStartRange: [0, 50],
    }
    resolveContestSettings(contest).randomStartRange[0] = 40
    expect(contest.randomStartRange).toEqual([0, 50])
  })
})

it('a contest never stores the settings of a room', () => {
  expect(sparseContestSettings({ partialPoints: 7, ...DEFAULT_ROOM_GAME_SETTINGS })).toStrictEqual({ partialPoints: 7 })
})

describe('changedContestSettings', () => {
  it('keeps what differs from the base, comparing the range by value', () => {
    const base = resolveContestSettings({
      maxRounds: 10,
      randomStartRange: [0, 50],
    })

    expect(changedContestSettings({
      ...base,
      randomStartRange: [0, 50],
    }, base)).toStrictEqual({})
    // Equal to the app's default, but not to the base.
    expect(changedContestSettings({
      ...base,
      maxRounds: null,
      randomStartRange: [10, 90],
    }, base)).toStrictEqual({
      maxRounds: null,
      randomStartRange: [10, 90],
    })
  })

  it('leaves out the settings of a game that a contest does not carry', () => {
    const game = {
      ...defaultLocalGameSettings(),
      saveGame: true,
      hostSeesAnswer: true,
      trackDuration: 15,
    }
    expect(changedContestSettings(game, resolveContestSettings())).toStrictEqual({ trackDuration: 15 })
  })
})

describe('sparseContestSettings', () => {
  it('drops the defaults and gives nothing when only they are left', () => {
    expect(sparseContestSettings({ ...DEFAULTS, trackDuration: 15 })).toStrictEqual({ trackDuration: 15 })
    expect(sparseContestSettings(DEFAULTS)).toBeUndefined()
    expect(sparseContestSettings(undefined)).toBeUndefined()
  })
})
