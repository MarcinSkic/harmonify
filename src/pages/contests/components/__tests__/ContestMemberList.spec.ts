import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import ContestMemberList from '../ContestMemberList.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

/** Mirrors how `ContestsView` feeds the list: the live contest from the store. */
async function mountList(contestId: string) {
  const Host = defineComponent({
    setup() {
      const contestsStore = useContestsStore()
      return () => {
        const contest = contestsStore.contests.find(contest => contest.id === contestId)
        return contest && h(ContestMemberList, { contest })
      }
    },
  })

  wrapper = mount(Host, { attachTo: document.body })
  await eventually(() => expect(document.querySelector('[data-testid^="dimension-"]')).not.toBeNull())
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

function confirmation(): HTMLElement | null {
  return document.querySelector('[role="alertdialog"]')
}

/** `Input` passes its value up in a watcher, so the blur has to wait for it like a real one does. */
async function rename(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
  input.dispatchEvent(new Event('blur'))
}

async function addCategory(contestId: string, dimensionId: string, displayName: string): Promise<string> {
  return ContestService.addCategory(contestId, dimensionId, {
    displayName,
    match: {
      all: [
        {
          is: { grouping: displayName },
        },
      ],
    },
    multiplier: 1.5,
  })
}

async function storedDimensions(contestId: string) {
  return (await db.contests.get(contestId))!.dimensions
}

async function storedDimensionNames(contestId: string): Promise<string[]> {
  return (await storedDimensions(contestId)).map(d => d.name)
}

async function storedCategoryNames(contestId: string): Promise<string[][]> {
  return (await storedDimensions(contestId)).map(d => d.categories.map(c => c.displayName))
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

describe('contestMemberList', () => {
  it('shows a single dimension without its name or remove button', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')

    await mountList(contestId)

    expect(document.querySelector('input[aria-label="Dimension name"]')).toBeNull()
    expect(buttonsLabelled(document, 'Remove dimension')).toHaveLength(0)
    expect(section(dimensionId).textContent).toContain('Easy')
    expect(section(dimensionId).textContent).toContain('×1.5')
  })

  it('moves a category only within its own dimension', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: firstId }] = await storedDimensions(contestId)
    const secondId = await ContestService.addDimension(contestId, 'Genre')
    await addCategory(contestId, firstId, 'Easy')
    await addCategory(contestId, firstId, 'Hard')
    await addCategory(contestId, secondId, 'Action')

    await mountList(contestId)

    // The only category of the second dimension cannot move either way, even though the contest has
    // categories before it.
    expect(buttonsLabelled(section(secondId), 'Move up').map(b => b.disabled)).toEqual([true])
    expect(buttonsLabelled(section(secondId), 'Move down').map(b => b.disabled)).toEqual([true])
    expect(buttonsLabelled(section(firstId), 'Move up').map(b => b.disabled)).toEqual([true, false])

    buttonsLabelled(section(firstId), 'Move up')[1].click()

    await eventually(async () => expect(await storedCategoryNames(contestId)).toEqual([
      ['Hard', 'Easy'],
      ['Action'],
    ]))
    await eventually(() => expect(section(firstId).textContent).toMatch(/Hard.*Easy/s))
  })

  it('opens the editor empty for a new category and filled in for an existing one', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')
    await addCategory(contestId, dimensionId, 'Hard')
    const nameInput = () => document.querySelector<HTMLInputElement>('#category-display-name')

    await mountList(contestId)

    buttonsLabelled(section(dimensionId), 'Edit category')[1].click()
    await eventually(() => expect(nameInput()?.value).toBe('Hard'))
    buttonWithText('Cancel').click()
    await eventually(() => expect(nameInput()).toBeNull())

    buttonWithText('Add category').click()
    await eventually(() => expect(nameInput()?.value).toBe(''))
  })

  it('deletes a category only once confirmed', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')
    await addCategory(contestId, dimensionId, 'Hard')

    await mountList(contestId)

    buttonsLabelled(section(dimensionId), 'Delete category')[0].click()
    await eventually(() => expect(confirmation()?.textContent).toContain('This deletes the "Easy" category for good.'))
    buttonWithText('Cancel').click()
    await eventually(() => expect(confirmation()).toBeNull())
    expect(await storedCategoryNames(contestId)).toEqual([
      ['Easy', 'Hard'],
    ])

    buttonsLabelled(section(dimensionId), 'Delete category')[0].click()
    await eventually(() => expect(confirmation()).not.toBeNull())
    buttonWithText('Delete').click()
    await eventually(async () => expect(await storedCategoryNames(contestId)).toEqual([
      ['Hard'],
    ]))
  })

  it('adds a dimension under the next free "Dimension N" name', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    await ContestService.addDimension(contestId, 'Dimension 3')

    await mountList(contestId)
    buttonWithText('Add dimension').click()

    await eventually(async () =>
      expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Dimension 3', 'Dimension 4']))
  })

  it('renames a dimension on blur and reverts a name another dimension holds', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const secondId = await ContestService.addDimension(contestId, 'Genre')

    await mountList(contestId)

    const input = section(secondId).querySelector<HTMLInputElement>('input[aria-label="Dimension name"]')!
    await rename(input, 'Difficulty')
    await eventually(async () => expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Difficulty']))
    // The name an edit is reverted to is the one the list shows, so the rename has to arrive first.
    await eventually(() => expect(wrapper!.findAllComponents({ name: 'ContestDimensionSection' })[1].props('dimension').name).toBe('Difficulty'))

    await rename(input, 'Categories')
    await eventually(() => expect(toast.error).toHaveBeenCalled())
    await eventually(() => expect(input.value).toBe('Difficulty'))
    expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Difficulty'])
  })

  it('removes an empty dimension at once and asks before removing one with categories', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: firstId }] = await storedDimensions(contestId)
    const emptyId = await ContestService.addDimension(contestId, 'Empty')
    const fullId = await ContestService.addDimension(contestId, 'Full')
    await addCategory(contestId, fullId, 'Easy')

    await mountList(contestId)

    buttonsLabelled(section(emptyId), 'Remove dimension')[0].click()
    await eventually(async () => expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Full']))

    buttonsLabelled(section(fullId), 'Remove dimension')[0].click()
    await eventually(() => expect(confirmation()?.textContent).toMatch(/deletes its\s+1 category for good/))
    expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Full'])

    buttonWithText('Remove').click()
    await eventually(async () => expect(await storedCategoryNames(contestId)).toEqual([
      [],
    ]))
    // Back to one dimension: its header goes away with the last removable sibling.
    await eventually(() => expect(buttonsLabelled(section(firstId), 'Remove dimension')).toHaveLength(0))
  })
})
