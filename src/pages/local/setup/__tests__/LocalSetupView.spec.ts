import type { VueWrapper } from '@vue/test-utils'
import type { FrozenNavidromeTrack } from '@/services/navidromeGameSource'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import LocalGameSettingsForm from '../components/LocalGameSettingsForm.vue'
import NavidromeGameSourcePicker from '../components/NavidromeGameSourcePicker.vue'
import LocalSetupView from '../LocalSetupView.vue'

vi.mock('vue-router', async importOriginal => ({
  ...await importOriginal<typeof import('vue-router')>(),
  onBeforeRouteLeave: vi.fn(),
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

function track(id: string): FrozenNavidromeTrack {
  return {
    id,
    overlayKey: id,
    title: id,
    playbackRange: null,
    fields: {
      work: ['Madoka'],
      side: [id],
    },
  }
}

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>()
  return {
    ...actual,
    NavidromeGameSourceService: {
      ...actual.NavidromeGameSourceService,
      materializePool: async () => ({
        tracks: [
          track('a'),
          track('b'),
        ],
        tagsError: null,
      }),
    },
  }
})

let wrapper: VueWrapper | null = null

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  await db.contests.clear()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
})

it('keeps the drawn pool when only the number of rounds changes', async () => {
  const contestId = await ContestService.addContest('Konkurs')
  const [dimension] = (await db.contests.get(contestId))!.dimensions
  for (const side of ['a', 'b']) {
    await ContestService.addCategory(contestId, dimension.id, {
      displayName: side,
      multiplier: 1,
      match: {
        all: [
          {
            is: { side },
          },
        ],
      },
    })
  }
  // Two tracks of one work and room for one: the draw decides which of them, so which category has it.
  await ContestService.setContestValueLimitations(contestId, [
    { name: 'work', selfLimit: 1 },
  ])

  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  wrapper = shallowMount(LocalSetupView)
  await vi.waitFor(() => expect(useContestsStore().contests).toHaveLength(1))
  const form = wrapper.findComponent(LocalGameSettingsForm)
  const counts = () => form.props('coverageReport')?.perCategory.map(({ count }) => count)

  form.vm.$emit('changeHostSettings', { gameMode: 'category' })
  form.vm.$emit('update:contestId', contestId)
  wrapper.findComponent(NavidromeGameSourcePicker).vm.$emit('update:selected', [
    { type: 'album', id: 'album', name: 'Album' },
  ])
  await vi.waitFor(() => expect(counts()).toEqual([0, 1]), { timeout: 3000 })

  // From here on a new draw would let the other track through.
  random.mockReturnValue(0.99)
  form.vm.$emit('change', { maxRounds: 7 })
  await vi.waitFor(() => expect(form.props('settings').maxRounds).toBe(7))
  expect(counts()).toEqual([0, 1])

  // The limitations do draw anew, so the check above could have failed.
  await ContestService.setContestValueLimitations(contestId, [
    { name: 'work', selfLimit: 1, multiValue: 'first' },
  ])
  await vi.waitFor(() => expect(counts()).toEqual([1, 0]))
})
