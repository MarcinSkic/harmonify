import type { VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { contestRepository } from '@/repositories'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import ContestGameSettings from '../ContestGameSettings.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null
let contestId: string

/** Mirrors how the page feeds the panel: a contest that follows the database. */
async function mountPanel() {
  const Host = defineComponent({
    setup() {
      const contestsStore = useContestsStore()
      return () => {
        const contest = contestsStore.contests.find(contest => contest.id === contestId)
        return contest && h(ContestGameSettings, { contest })
      }
    },
  })
  wrapper = mount(Host, { attachTo: document.body })
  await eventually(() => expect(wrapper!.find('section').exists()).toBe(true))
}

function numberField(label: string) {
  const id = wrapper!.findAll('label').find(candidate => candidate.text() === label)!.attributes('for')
  return wrapper!.find<HTMLInputElement>(`[id="${id}"]`)
}

async function storedSettings() {
  return (await db.contests.get(contestId))!.settings
}

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.spyOn(toast, 'error')
  await db.contests.clear()
  contestId = await ContestService.addContest('Konkurs')
})

afterEach(() => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
})

describe('contestGameSettings', () => {
  it('shows the settings of the contest over the defaults and saves a change at once', async () => {
    await ContestService.updateContestSettings(contestId, { trackDuration: 15 })
    await mountPanel()
    expect(numberField('Track duration').element.value).toBe('15')
    expect(numberField('Partial points (bonus)').element.value).toBe('2')

    await wrapper!.find('button[aria-label="No round limit"]').trigger('click')

    await eventually(async () => expect(await storedSettings()).toEqual({ trackDuration: 15, maxRounds: 10 }))
    expect(numberField('Rounds').element.value).toBe('10')
  })

  it('counts every one of quick steps', async () => {
    await mountPanel()

    // Only the render is waited for, not the database.
    for (let i = 0; i < 5; i++)
      await numberField('Track duration').trigger('keydown', { key: 'ArrowUp' })

    expect(numberField('Track duration').element.value).toBe('25')
    await eventually(async () => expect(await storedSettings()).toEqual({ trackDuration: 25 }))
  })

  it('follows a change made elsewhere', async () => {
    await mountPanel()
    await ContestService.updateContestSettings(contestId, { trackDuration: 7 })
    await eventually(() => expect(numberField('Track duration').element.value).toBe('7'))
  })

  it('goes back to the stored value and says why when saving fails', async () => {
    await mountPanel()
    vi.spyOn(contestRepository, 'change').mockRejectedValueOnce(new Error('Disk full'))

    await numberField('Track duration').trigger('keydown', { key: 'ArrowUp' })

    await eventually(() => expect(toast.error).toHaveBeenCalledWith('Failed to save game settings: Disk full'))
    await eventually(() => expect(numberField('Track duration').element.value).toBe('20'))
  })
})
