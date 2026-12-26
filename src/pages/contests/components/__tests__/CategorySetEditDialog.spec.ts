import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { ContestService } from '@/services'
import CategorySetEditDialog from '../CategorySetEditDialog.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.spyOn(toast, 'error')
  await db.categorySets.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

it('stays open and says why when another set holds the name', async () => {
  await ContestService.addCategorySet('Taken')

  wrapper = mount(CategorySetEditDialog, {
    props: { open: true, categorySet: null },
    attachTo: document.body,
  })
  const input = await eventually(() => {
    const element = document.querySelector<HTMLInputElement>('#set-name')
    expect(element).not.toBeNull()
    return element!
  })
  input.value = 'Taken'
  input.dispatchEvent(new Event('input'))
  await flushPromises()
  input.form!.dispatchEvent(new Event('submit', { cancelable: true }))

  await eventually(() => expect(toast.error).toHaveBeenCalledWith('Failed to save set: Set "Taken" already exists'))
  expect(wrapper.emitted('update:open')).toBeUndefined()
  expect(await db.categorySets.count()).toBe(1)
})
