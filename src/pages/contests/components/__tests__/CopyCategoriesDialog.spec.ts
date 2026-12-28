import type { VueWrapper } from '@vue/test-utils'
import type { Contest } from '@/db/schemas'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { toast } from 'vue-sonner'
import { Select } from '@/components/ui/select'
import { db } from '@/db'
import { contestRepository } from '@/repositories'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import CopyCategoriesDialog from '../CopyCategoriesDialog.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

/** Stores a contest with the given category names in each dimension. */
async function addContest(name: string, dimensions: Record<string, string[]>): Promise<Contest> {
  const id = await ContestService.addContest(name)
  const [{ id: firstId }] = (await stored(id)).dimensions
  for (const [index, [dimensionName, categories]] of Object.entries(dimensions).entries()) {
    const dimensionId = index === 0
      ? firstId
      : await ContestService.addDimension(id, dimensionName)
    if (index === 0)
      await ContestService.updateDimension(id, firstId, { name: dimensionName })
    for (const displayName of categories) {
      await ContestService.addCategory(id, dimensionId, {
        displayName,
        multiplier: 1.5,
        match: {
          all: [
            {
              is: { grouping: displayName },
            },
          ],
        },
      })
    }
  }
  return stored(id)
}

async function stored(id: string): Promise<Contest> {
  return (await db.contests.get(id))!
}

async function storedNames(id: string): Promise<string[][]> {
  return (await stored(id)).dimensions.map(d => d.categories.map(c => c.displayName))
}

/** Opens the dialog for the first dimension of the contest. */
async function openDialog(contest: Contest) {
  const contestsStore = useContestsStore()
  await eventually(() => expect(contestsStore.isLoaded).toBe(true))

  const open = ref(true)
  const Host = defineComponent({
    setup: () => () => h(CopyCategoriesDialog, {
      contest,
      'dimension': contest.dimensions[0],
      'open': open.value,
      'onUpdate:open': (value: boolean) => (open.value = value),
    }),
  })
  wrapper = mount(Host, { attachTo: document.body })
  await eventually(() => expect(dialog()).not.toBeNull())
  return open
}

function dialog(): HTMLElement | null {
  return document.querySelector('[role="dialog"]')
}

function row(name: string): { box: HTMLButtonElement, note: string } {
  const label = [
    ...dialog()!.querySelectorAll('label'),
  ].find(candidate => candidate.querySelector(':scope > span')?.textContent === name)
  if (!label)
    throw new Error(`No "${name}" category`)
  return {
    box: label.querySelector('button')!,
    note: label.querySelector(':scope > span:last-child')!.textContent!.trim(),
  }
}

function checkedNames(names: string[]): string[] {
  return names.filter(name => row(name).box.getAttribute('aria-checked') === 'true')
}

function buttons(text: string | RegExp): HTMLButtonElement[] {
  return [
    ...dialog()!.querySelectorAll('button'),
  ].filter(button => typeof text === 'string'
    ? button.textContent!.trim() === text
    : text.test(button.textContent!.trim()))
}

function submit(): HTMLButtonElement {
  return buttons(/^Copy \d+ categor/)[0]
}

function submitLabel(): string {
  return submit().textContent!.trim()
}

async function click(element: HTMLElement) {
  element.click()
  await flushPromises()
}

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

describe('copying categories from another contest', () => {
  it('offers the other contests only, grouped by dimension, with used names disabled', async () => {
    const target = await addContest('Target', {
      Mine: ['Own'],
      Other: ['Action'],
    })
    await addContest('Source', {
      Difficulty: ['Easy'],
      Genre: ['Action', 'Drama'],
      Empty: [],
    })
    await openDialog(target)

    expect(dialog()!.querySelector('h2')!.textContent!.trim()).toBe('Copy to Mine')
    expect(wrapper!.findComponent(Select).props('modelValue')).not.toBe(target.id)
    expect(Array.from(dialog()!.querySelectorAll('h3'), h3 => h3.textContent!.trim())).toEqual(['Difficulty', 'Genre'])

    // Used in the other dimension of the target, which is as much in the way.
    expect(row('Action').box.disabled).toBe(true)
    expect(row('Action').note).toBe('Already in this contest')
    expect(row('Drama').box.disabled).toBe(false)
    expect(row('Drama').note).toBe('×1.5')
    expect(submitLabel()).toBe('Copy 0 categories')
    expect(submit().disabled).toBe(true)
  })

  it('names no dimensions where there is only one', async () => {
    const target = await addContest('Target', { Mine: [] })
    await addContest('Source', {
      Categories: ['Easy'],
    })
    await openDialog(target)

    expect(dialog()!.querySelector('h2')!.textContent!.trim()).toBe('Copy categories')
    expect(dialog()!.querySelector('h3')).toBeNull()
    expect(buttons('Select all')).toHaveLength(1)
  })

  it('selects all available categories of one group and clears them again', async () => {
    const target = await addContest('Target', {
      Mine: ['Action'],
    })
    await addContest('Source', {
      Difficulty: ['Easy'],
      Genre: ['Action', 'Drama', 'Comedy'],
      Taken: [],
    })
    await openDialog(target)
    const names = ['Easy', 'Action', 'Drama', 'Comedy']

    await click(buttons('Select all')[1])
    expect(checkedNames(names)).toEqual(['Drama', 'Comedy'])
    expect(submitLabel()).toBe('Copy 2 categories')

    await click(buttons('Clear')[0])
    expect(checkedNames(names)).toEqual([])
  })

  it('copies the selected categories in the order of the source and closes', async () => {
    const target = await addContest('Target', {
      Mine: ['Own'],
      Other: [],
    })
    const source = await addContest('Source', {
      Difficulty: ['Easy', 'Hard'],
      Genre: ['Drama'],
    })
    const open = await openDialog(target)

    await click(row('Drama').box)
    await click(row('Hard').box)
    expect(submitLabel()).toBe('Copy 2 categories')
    await click(submit())

    await eventually(() => expect(open.value).toBe(false))
    expect(await storedNames(target.id)).toEqual([
      ['Own', 'Hard', 'Drama'],
      [],
    ])
    expect(await stored(source.id)).toEqual(source)
  })

  it('forgets the selection when the source changes', async () => {
    const target = await addContest('Target', { Mine: [] })
    await addContest('A', {
      Categories: ['Easy'],
    })
    const other = await addContest('B', {
      Categories: ['Easy', 'Hard'],
    })
    await openDialog(target)

    await click(row('Easy').box)
    expect(submitLabel()).toBe('Copy 1 category')

    wrapper!.findComponent(Select).vm.$emit('update:modelValue', other.id)
    await flushPromises()

    expect(checkedNames(['Easy', 'Hard'])).toEqual([])
    expect(submit().disabled).toBe(true)
  })

  it('stays open with the selection and says why when copying fails', async () => {
    const target = await addContest('Target', { Mine: [] })
    await addContest('Source', {
      Categories: ['Easy'],
    })
    const open = await openDialog(target)
    vi.spyOn(contestRepository, 'change').mockRejectedValueOnce(new Error('Disk full'))

    await click(row('Easy').box)
    await click(submit())

    await eventually(() => expect(toast.error).toHaveBeenCalledWith('Failed to copy categories: Disk full'))
    expect(open.value).toBe(true)
    expect(checkedNames(['Easy'])).toEqual(['Easy'])
    expect(submit().disabled).toBe(false)
    expect(await storedNames(target.id)).toEqual([[]])
  })
})
