import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { db } from '@/db'
import { LibraryService } from '@/services'
import { useCategoriesStore, useCategorySetsStore } from '@/stores'
import CategorySetMemberList from '../CategorySetMemberList.vue'

let wrapper: VueWrapper | null = null

/** Mirrors how `CategorySetCard` feeds the list: the store's live dimensions of one set. */
function mountList(setId: string) {
  const Host = defineComponent({
    setup() {
      const categorySetsStore = useCategorySetsStore()
      // Started with the host, as the view does, so names are loaded by the time sections mount.
      useCategoriesStore()
      return () => h(CategorySetMemberList, {
        setId,
        dimensions: categorySetsStore.getDimensionsWithMembers(setId),
      })
    },
  })

  wrapper = mount(Host, { attachTo: document.body })
}

async function settle() {
  await flushPromises()
  await new Promise(resolve => setTimeout(resolve, 20))
  await flushPromises()
}

function section(dimensionId: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-testid="dimension-${dimensionId}"]`)
  if (!element)
    throw new Error(`No section for dimension ${dimensionId}`)
  return element
}

function buttonsLabelled(root: ParentNode, label: string): HTMLButtonElement[] {
  return [
    ...root.querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`),
  ]
}

function buttonWithText(text: string): HTMLButtonElement {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>('button'),
  ]
    .find(candidate => candidate.textContent?.trim() === text)
  if (!button)
    throw new Error(`No "${text}" button`)
  return button
}

/** `Input` passes its value up in a watcher, so the blur has to wait for it like a real one does. */
async function rename(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
  input.dispatchEvent(new Event('blur'))
}

async function addCategory(displayName: string): Promise<string> {
  return LibraryService.addCategory({
    displayName,
    match: {
      all: [
        {
          is: { grouping: displayName },
        },
      ],
    },
    multiplier: 1,
  })
}

async function storedDimensionNames(setId: string): Promise<string[]> {
  return (await db.categorySets.get(setId))!.dimensions.map(d => d.name)
}

beforeEach(async () => {
  setActivePinia(createPinia())
  await db.categories.clear()
  await db.categorySets.clear()
  await db.categorySetMembers.clear()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('categorySetMemberList', () => {
  it('shows a single dimension without its name or remove button', async () => {
    const setId = await LibraryService.addCategorySet('Konkurs')
    const dimensionId = (await db.categorySets.get(setId))!.dimensions[0].id
    await LibraryService.addCategoryToSet(setId, dimensionId, await addCategory('Easy'))

    mountList(setId)
    await settle()

    expect(document.querySelector('input[aria-label="Dimension name"]')).toBeNull()
    expect(buttonsLabelled(document, 'Remove dimension')).toHaveLength(0)
    expect(section(dimensionId).textContent).toContain('Easy')
    expect(section(dimensionId).textContent).toContain('×1')
  })

  it('moves a category only within its own dimension', async () => {
    const setId = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(setId))!.dimensions[0].id
    const secondId = await LibraryService.addDimension(setId, 'Genre')
    const [easy, hard, action] = [await addCategory('Easy'), await addCategory('Hard'), await addCategory('Action')]
    await LibraryService.addCategoryToSet(setId, firstId, easy)
    await LibraryService.addCategoryToSet(setId, firstId, hard)
    await LibraryService.addCategoryToSet(setId, secondId, action)

    mountList(setId)
    await settle()

    // The first (and only) member of the second dimension cannot move either way, even though the
    // flat list of the set has a member before it.
    expect(buttonsLabelled(section(secondId), 'Move up').map(b => b.disabled)).toEqual([true])
    expect(buttonsLabelled(section(secondId), 'Move down').map(b => b.disabled)).toEqual([true])
    expect(buttonsLabelled(section(firstId), 'Move up').map(b => b.disabled)).toEqual([true, false])

    buttonsLabelled(section(firstId), 'Move up')[1].click()
    await settle()

    const members = await LibraryService.getMembersForSet(setId)
    expect(members.map(m => m.categoryId)).toEqual([hard, easy, action])
  })

  it('adds a dimension under the next free "Dimension N" name', async () => {
    const setId = await LibraryService.addCategorySet('Konkurs')
    await LibraryService.addDimension(setId, 'Dimension 3')

    mountList(setId)
    await settle()

    buttonWithText('Add dimension').click()
    await settle()

    expect(await storedDimensionNames(setId)).toEqual(['Categories', 'Dimension 3', 'Dimension 4'])
  })

  it('renames a dimension on blur and reverts a name another dimension holds', async () => {
    const setId = await LibraryService.addCategorySet('Konkurs')
    const secondId = await LibraryService.addDimension(setId, 'Genre')

    mountList(setId)
    await settle()

    const input = section(secondId).querySelector<HTMLInputElement>('input[aria-label="Dimension name"]')!
    await rename(input, 'Difficulty')
    await settle()
    expect(await storedDimensionNames(setId)).toEqual(['Categories', 'Difficulty'])

    await rename(input, 'Categories')
    await settle()
    expect(await storedDimensionNames(setId)).toEqual(['Categories', 'Difficulty'])
    expect(input.value).toBe('Difficulty')
  })

  it('removes an empty dimension at once and asks before removing one with categories', async () => {
    const setId = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(setId))!.dimensions[0].id
    const emptyId = await LibraryService.addDimension(setId, 'Empty')
    const fullId = await LibraryService.addDimension(setId, 'Full')
    await LibraryService.addCategoryToSet(setId, fullId, await addCategory('Easy'))

    mountList(setId)
    await settle()

    buttonsLabelled(section(emptyId), 'Remove dimension')[0].click()
    await settle()
    expect(await storedDimensionNames(setId)).toEqual(['Categories', 'Full'])

    buttonsLabelled(section(fullId), 'Remove dimension')[0].click()
    await settle()
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(await storedDimensionNames(setId)).toEqual(['Categories', 'Full'])

    buttonWithText('Remove').click()
    await settle()
    expect(await storedDimensionNames(setId)).toEqual(['Categories'])
    expect(await LibraryService.getMembersForSet(setId)).toEqual([])
    // Back to one dimension: its header goes away with the last removable sibling.
    expect(buttonsLabelled(section(firstId), 'Remove dimension')).toHaveLength(0)
  })
})
