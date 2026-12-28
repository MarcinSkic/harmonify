import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { contestRepository } from '@/repositories'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import ContestEditor from '../ContestEditor.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

/** Mirrors how `ContestView` feeds the editor: a contest that follows the database. */
async function mountEditor(contestId: string) {
  const Host = defineComponent({
    setup() {
      const contestsStore = useContestsStore()
      return () => {
        const contest = contestsStore.contests.find(contest => contest.id === contestId)
        return contest && h(ContestEditor, { contest })
      }
    },
  })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/contests', name: 'contests', component: Host },
      { path: '/contests/:id', name: 'contest', component: Host },
    ],
  })
  await router.push(`/contests/${contestId}`)

  wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      plugins: [router],
    },
  })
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

/** The button of a category that opens its editor. */
function tile(displayName: string): HTMLButtonElement {
  return buttonsLabelled(document, `Actions for ${displayName}`)[0].parentElement!.querySelector('button')!
}

function confirmation(): HTMLElement | null {
  return document.querySelector('[role="alertdialog"]')
}

/** Opens the "⋮" menu of a category and returns its items by their text. */
async function openMenu(displayName: string): Promise<Map<string, HTMLElement>> {
  buttonsLabelled(document, `Actions for ${displayName}`)[0].click()
  return eventually(() => {
    const items = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ]
    expect(items.length).toBeGreaterThan(0)
    return new Map(items.map(item => [
      item.textContent!.trim(),
      item,
    ]))
  })
}

async function chooseFromMenu(displayName: string, label: string) {
  const items = await openMenu(displayName)
  items.get(label)!.click()
  await eventually(() => expect(document.querySelector('[role="menu"]')).toBeNull())
}

function nameInput(dimensionId: string): HTMLInputElement | null {
  return section(dimensionId).querySelector('input[aria-label="Dimension name"]')
}

/** `Input` passes its value up in a watcher, so the blur has to wait for it like a real one does. */
async function rename(dimensionId: string, value: string) {
  buttonsLabelled(section(dimensionId), 'Rename dimension')[0].click()
  const input = await eventually(() => {
    expect(nameInput(dimensionId)).not.toBeNull()
    return nameInput(dimensionId)!
  })
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
  return input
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

describe('contestEditor', () => {
  it('shows a single dimension without its name or remove button', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')

    await mountEditor(contestId)

    expect(section(dimensionId).textContent).not.toContain('Categories')
    expect(buttonsLabelled(document, 'Rename dimension')).toHaveLength(0)
    expect(buttonsLabelled(document, 'Remove dimension')).toHaveLength(0)
    expect(section(dimensionId).textContent).toContain('Easy')
    expect(section(dimensionId).textContent).toContain('grouping is Easy')
    expect(section(dimensionId).textContent).toContain('×1.5')
  })

  it('moves a category within its dimension and to another one from its menu', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: firstId }] = await storedDimensions(contestId)
    const secondId = await ContestService.addDimension(contestId, 'Genre')
    for (const name of ['Easy', 'Medium', 'Hard'])
      await addCategory(contestId, firstId, name)
    await addCategory(contestId, secondId, 'Action')

    await mountEditor(contestId)

    await chooseFromMenu('Easy', 'Move later')
    await eventually(() => expect(section(firstId).textContent).toMatch(/Medium.*Easy.*Hard/s))
    await chooseFromMenu('Hard', 'Move earlier')
    await eventually(() => expect(section(firstId).textContent).toMatch(/Medium.*Hard.*Easy/s))
    await chooseFromMenu('Medium', 'Move to Genre')

    await eventually(() => expect(section(secondId).textContent).toMatch(/Action.*Medium/s))
    expect(await storedCategoryNames(contestId)).toEqual([
      ['Hard', 'Easy'],
      ['Action', 'Medium'],
    ])
  })

  it.each([
    [
      'Easy',
      ['Move later', 'Move to Genre', 'Delete'],
    ],
    [
      'Hard',
      ['Move earlier', 'Move to Genre', 'Delete'],
    ],
    [
      'Action',
      ['Move to Categories', 'Delete'],
    ],
  ])('offers %s only the moves it can make', async (name, labels) => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: firstId }] = await storedDimensions(contestId)
    const secondId = await ContestService.addDimension(contestId, 'Genre')
    await addCategory(contestId, firstId, 'Easy')
    await addCategory(contestId, firstId, 'Hard')
    await addCategory(contestId, secondId, 'Action')

    await mountEditor(contestId)

    expect([
      ...(await openMenu(name)).keys(),
    ]).toEqual(labels)
  })

  it('says why a category could not be moved', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')
    await addCategory(contestId, dimensionId, 'Hard')
    vi.spyOn(contestRepository, 'change').mockRejectedValueOnce(new Error('Disk full'))

    await mountEditor(contestId)
    await chooseFromMenu('Easy', 'Move later')

    await eventually(() => expect(toast.error).toHaveBeenCalledWith('Failed to move category: Disk full'))
  })

  it('opens the editor empty for a new category and filled in for an existing one', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')
    await addCategory(contestId, dimensionId, 'Hard')
    const displayNameInput = () => document.querySelector<HTMLInputElement>('#category-display-name')

    await mountEditor(contestId)

    tile('Hard').click()
    await eventually(() => expect(displayNameInput()?.value).toBe('Hard'))
    buttonWithText('Cancel').click()
    await eventually(() => expect(displayNameInput()).toBeNull())

    buttonWithText('Add category').click()
    await eventually(() => expect(displayNameInput()?.value).toBe(''))
  })

  it('deletes a category only once confirmed', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await addCategory(contestId, dimensionId, 'Easy')
    await addCategory(contestId, dimensionId, 'Hard')

    await mountEditor(contestId)

    await chooseFromMenu('Easy', 'Delete')
    await eventually(() => expect(confirmation()?.textContent).toContain('This deletes the "Easy" category for good.'))
    buttonWithText('Cancel').click()
    await eventually(() => expect(confirmation()).toBeNull())
    expect(await storedCategoryNames(contestId)).toEqual([
      ['Easy', 'Hard'],
    ])

    await chooseFromMenu('Easy', 'Delete')
    await eventually(() => expect(confirmation()).not.toBeNull())
    buttonWithText('Delete').click()
    await eventually(async () => expect(await storedCategoryNames(contestId)).toEqual([
      ['Hard'],
    ]))
  })

  it('offers copying in every dimension once there is another contest to copy from', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: dimensionId }] = await storedDimensions(contestId)
    await mountEditor(contestId)

    const copy = () => buttonWithText('Copy from contest')
    expect(copy().disabled).toBe(true)
    expect(copy().getAttribute('aria-description')).toBe('There is no other contest to copy from')
    expect(copy().parentElement!.title).toBe('There is no other contest to copy from')

    await ContestService.addContest('Other')
    await eventually(() => expect(copy().disabled).toBe(false))
    expect(copy().getAttribute('aria-description')).toBeNull()
    expect(section(dimensionId).contains(copy())).toBe(true)

    copy().click()
    await eventually(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Copy categories'))
  })

  it('adds a dimension under the next free "Dimension N" name', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    await ContestService.addDimension(contestId, 'Dimension 3')

    await mountEditor(contestId)
    buttonWithText('Add dimension').click()

    await eventually(async () =>
      expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Dimension 3', 'Dimension 4']))
  })

  it('renames a dimension on blur and keeps the old name when another dimension holds the new one', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const secondId = await ContestService.addDimension(contestId, 'Genre')
    const heading = () => section(secondId).querySelector('h2')?.textContent?.trim()

    await mountEditor(contestId)

    const input = await rename(secondId, 'Difficulty')
    input.dispatchEvent(new Event('blur'))
    await eventually(() => expect(heading()).toBe('Difficulty'))
    expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Difficulty'])

    const again = await rename(secondId, 'Categories')
    again.dispatchEvent(new Event('blur'))
    await eventually(() => expect(toast.error).toHaveBeenCalled())
    expect(heading()).toBe('Difficulty')
    expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Difficulty'])
  })

  it('saves a dimension name on Enter and gives it up on Escape', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const secondId = await ContestService.addDimension(contestId, 'Genre')
    await mountEditor(contestId)

    const escaped = await rename(secondId, 'Dropped')
    escaped.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await eventually(() => expect(nameInput(secondId)).toBeNull())

    const entered = await rename(secondId, 'Difficulty')
    entered.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await eventually(async () => expect(await storedDimensionNames(contestId)).toEqual(['Categories', 'Difficulty']))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('removes an empty dimension at once and asks before removing one with categories', async () => {
    const contestId = await ContestService.addContest('Konkurs')
    const [{ id: firstId }] = await storedDimensions(contestId)
    const emptyId = await ContestService.addDimension(contestId, 'Empty')
    const fullId = await ContestService.addDimension(contestId, 'Full')
    await addCategory(contestId, fullId, 'Easy')

    await mountEditor(contestId)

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
