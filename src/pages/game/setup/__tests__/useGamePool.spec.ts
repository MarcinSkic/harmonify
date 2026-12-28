import type { EffectScope } from 'vue'
import type { Contest } from '@/db/schemas'
import type { NavidromeGameSourceService } from '@/services'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { NavidromeService } from '@/services'
import { useNavidromeStore } from '@/stores'
import { useGamePool } from '../useGamePool'

const materializePool = vi.hoisted(() => vi.fn<typeof NavidromeGameSourceService.materializePool>())

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>()
  return {
    ...actual,
    NavidromeGameSourceService: {
      ...actual.NavidromeGameSourceService,
      materializePool,
    },
  }
})

const DEBOUNCE = 500

function track(id: string): FrozenNavidromeTrack {
  return {
    id,
    overlayKey: id,
    title: id,
    playbackRange: null,
    fields: {
      work: ['Madoka'],
    },
  }
}

function album(id: string): NavidromeGameSourceRef {
  return { type: 'album', id, name: id }
}

/** One track of a work at most. */
const contest: Contest = {
  id: 'contest',
  name: 'Konkurs',
  dimensions: [],
  basePoints: 10,
  valueLimitations: [
    { name: 'work', selfLimit: 1 },
  ],
  minDistances: [],
  createdAt: 1,
}

let scope: EffectScope

function openPool() {
  const sources = ref<NavidromeGameSourceRef[]>([])
  const settings = ref({
    ...defaultLocalGameSettings(),
    saveGame: true,
  })
  const selectedContest = ref<Contest | undefined>(contest)
  const gamePool = scope.run(() => useGamePool(sources, settings, selectedContest))!
  return { sources, settings, ...gamePool }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout'],
  })
  localStorage.clear()
  setActivePinia(createPinia())
  scope = effectScope()
  materializePool.mockReset()
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

describe('useGamePool', () => {
  it('cuts the pool with the limits of the contest in category mode only', async () => {
    materializePool.mockResolvedValue({
      tracks: [
        track('a'),
        track('b'),
      ],
      tagsError: null,
    })
    const { sources, settings, poolBeforeLimits, totalTracks } = openPool()
    settings.value.gameMode = 'random'
    sources.value = [
      album('one'),
    ]
    await vi.advanceTimersByTimeAsync(DEBOUNCE)
    expect(totalTracks.value).toBe(2)

    settings.value.gameMode = 'category'
    await nextTick()
    expect(totalTracks.value).toBe(1)
    expect(poolBeforeLimits.value).toBe(2)
  })

  it('stays pending until the tracks of the latest sources are in, and ignores a late answer for the previous ones', async () => {
    const answers: Array<(tracks: FrozenNavidromeTrack[]) => void> = []
    materializePool.mockImplementation(() => new Promise((resolve) => {
      answers.push(tracks => resolve({ tracks, tagsError: null }))
    }))
    const { sources, poolPending, poolBeforeLimits } = openPool()
    sources.value = [
      album('one'),
    ]
    await vi.advanceTimersByTimeAsync(DEBOUNCE)
    sources.value = [
      album('one'),
      album('two'),
    ]
    await vi.advanceTimersByTimeAsync(DEBOUNCE)
    expect(answers).toHaveLength(2)

    answers[0]([
      track('a'),
    ])
    await vi.advanceTimersByTimeAsync(0)
    expect(poolPending.value).toBe(true)
    expect(poolBeforeLimits.value).toBe(0)

    answers[1]([
      track('a'),
      track('b'),
    ])
    await vi.advanceTimersByTimeAsync(0)
    expect(poolPending.value).toBe(false)
    expect(poolBeforeLimits.value).toBe(2)
  })

  it('fetches the pool again after a new login, when the last fetch failed', async () => {
    materializePool.mockRejectedValueOnce(new NavidromeService.NavidromeError('sessionExpired'))
    materializePool.mockResolvedValue({
      tracks: [
        track('a'),
      ],
      tagsError: null,
    })
    const navidromeStore = useNavidromeStore()
    navidromeStore.status = 'connected'
    const { sources, poolUnavailable, totalTracks } = openPool()
    sources.value = [
      album('one'),
    ]
    await vi.advanceTimersByTimeAsync(DEBOUNCE)
    expect(poolUnavailable.value).toBe(true)
    expect(navidromeStore.status).toBe('expired')

    navidromeStore.status = 'connected'
    await vi.advanceTimersByTimeAsync(0)
    expect(poolUnavailable.value).toBe(false)
    expect(totalTracks.value).toBe(1)

    // With a complete pool there is nothing to refresh.
    navidromeStore.status = 'connecting'
    await nextTick()
    navidromeStore.status = 'connected'
    await vi.advanceTimersByTimeAsync(0)
    expect(materializePool).toHaveBeenCalledTimes(2)
  })
})
