import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { ContestService } from '@/services'
import ContestEditDialog from '../ContestEditDialog.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.spyOn(toast, 'error')
  await db.contests.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

it('stays open and says why when another contest holds the name', async () => {
  await ContestService.addContest('Taken')

  wrapper = mount(ContestEditDialog, {
    props: { open: true, contest: null },
    attachTo: document.body,
  })
  const input = await eventually(() => {
    const element = document.querySelector<HTMLInputElement>('#contest-name')
    expect(element).not.toBeNull()
    return element!
  })
  input.value = 'Taken'
  input.dispatchEvent(new Event('input'))
  await flushPromises()
  input.form!.dispatchEvent(new Event('submit', { cancelable: true }))

  await eventually(() => expect(toast.error).toHaveBeenCalledWith('Failed to save contest: Contest "Taken" already exists'))
  expect(wrapper.emitted('update:open')).toBeUndefined()
  expect(await db.contests.count()).toBe(1)
})
