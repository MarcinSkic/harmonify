import type { EffectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, isReactive } from 'vue'
import { db } from '@/db'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import { useSetupSettings } from '../useSetupSettings'

let scope: EffectScope
let contestId: string

function openSetup() {
  return scope.run(useSetupSettings)!
}

/** With the contest picked in category mode. */
async function openWithContest() {
  const setup = openSetup()
  await vi.waitFor(() => expect(useContestsStore().contests).toHaveLength(1))
  setup.changeHostSettings({ gameMode: 'category' })
  setup.contestId.value = contestId
  return setup
}

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  scope = effectScope()
  await db.contests.clear()
  contestId = await ContestService.addContest('Konkurs')
  await ContestService.updateContestSettings(contestId, { trackDuration: 15, maxRounds: 30 })
})

afterEach(() => scope.stop())

describe('useSetupSettings', () => {
  it('lays the contest and the changes to it over the form, and leaves the form as it was', async () => {
    const { settings, changedSettings, change, changeHostSettings } = await openWithContest()
    expect(settings.value).toMatchObject({ trackDuration: 15, maxRounds: 30, partialPoints: 2 })
    expect(changedSettings.value).toEqual([])

    change({ trackDuration: 12 })
    change({ maxRounds: null })
    expect(settings.value).toMatchObject({ trackDuration: 12, maxRounds: null })
    expect(changedSettings.value).toEqual(['maxRounds', 'trackDuration'])

    changeHostSettings({ gameMode: 'random', hostSeesAnswer: true })
    expect(settings.value).toMatchObject({ trackDuration: 20, maxRounds: null })
    expect(changedSettings.value).toEqual([])
    change({ trackDuration: 8 })

    changeHostSettings({ gameMode: 'category' })
    expect(settings.value).toMatchObject({ trackDuration: 12, hostSeesAnswer: true })
    changeHostSettings({ gameMode: 'random' })
    expect(settings.value.trackDuration).toBe(8)
  })

  it('keeps the changes and follows the contest where there are none', async () => {
    const { settings, change, changedSettings, resetToContest } = await openWithContest()
    change({ trackDuration: 12 })

    await ContestService.updateContestSettings(contestId, { partialPoints: 7 })
    await vi.waitFor(() => expect(settings.value.partialPoints).toBe(7))
    expect(settings.value.trackDuration).toBe(12)

    resetToContest()
    expect(settings.value).toMatchObject({ trackDuration: 15, partialPoints: 7 })
    expect(changedSettings.value).toEqual([])
  })

  it('does not count a changed range while the start is not random', async () => {
    const { change, changedSettings } = await openWithContest()
    change({
      randomStartRange: [0, 50],
    })
    expect(changedSettings.value).toEqual(['randomStartRange'])

    change({ trackStartMode: 'beginning' })
    expect(changedSettings.value).toEqual(['trackStartMode'])
  })

  it('has the settings of a room only there, with the percent only where it counts', async () => {
    const local = openSetup()
    local.changeHostSettings({ gameMode: 'category' })
    expect(local.settings.value).not.toHaveProperty('answersOnDevices')
    expect(local.settings.value).not.toHaveProperty('outOfTurnPercent')

    const { settings, changedSettings, changeHostSettings } = scope.run(() => useSetupSettings(true))!
    expect(settings.value.answersOnDevices).toBe(true)
    expect(settings.value).not.toHaveProperty('outOfTurnPercent')

    changeHostSettings({ gameMode: 'category' })
    expect(settings.value.outOfTurnPercent).toBe(25)
    changeHostSettings({ outOfTurnPercent: 40 })
    changeHostSettings({ answersOnDevices: false })
    expect(settings.value.answersOnDevices).toBe(false)
    expect(settings.value).not.toHaveProperty('outOfTurnPercent')
    changeHostSettings({ answersOnDevices: true })
    expect(settings.value.outOfTurnPercent).toBe(40)
    expect(changedSettings.value).toEqual([])
  })

  it('gives plain settings that share nothing with the form', () => {
    const { settings, change } = openSetup()
    expect(isReactive(settings.value.randomStartRange)).toBe(false)
    settings.value.randomStartRange[0] = 77
    change({ trackDuration: 5 })
    expect(settings.value.randomStartRange).toEqual([10, 90])
  })
})
