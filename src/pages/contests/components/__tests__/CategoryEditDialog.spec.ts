import type { VueWrapper } from '@vue/test-utils'
import type { Ref } from 'vue'
import type { Category, CategorySet } from '@/db/schemas'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, shallowRef } from 'vue'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { ContestService } from '@/services'
import CategoryEditDialog from '../CategoryEditDialog.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

interface Harness {
  open: Ref<boolean>
  editing: Ref<Category | null>
}

/** Mirrors how `CategorySetDimensionSection` drives the dialog: an `open` flag and the category being edited. */
function mountDialog(categorySet: CategorySet): Harness {
  const open = ref(false)
  const editing = shallowRef<Category | null>(null)

  const Host = defineComponent({
    setup() {
      return () => h(CategoryEditDialog, {
        'open': open.value,
        'categorySet': categorySet,
        'dimensionId': categorySet.dimensions[1].id,
        'category': editing.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
      })
    },
  })

  wrapper = mount(Host, { attachTo: document.body })
  return { open, editing }
}

/** The dialog content is teleported, so it is read off the document rather than off the wrapper. */
function inputs(): HTMLInputElement[] {
  return [
    ...document.querySelectorAll<HTMLInputElement>('[role="dialog"] input'),
  ]
}

/**
 * The predicate editor's own inputs, told apart from the name/description/multiplier ones by their
 * placeholders — the operator decides how many a row renders.
 */
const CONDITION_PLACEHOLDERS = [
  'Field',
  'Value',
  'Number',
  'From',
  'To',
]

function conditionInputs(): HTMLInputElement[] {
  return inputs().filter(input => CONDITION_PLACEHOLDERS.includes(input.placeholder))
}

function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
}

function buttonLabelled(label: string): HTMLElement {
  const button = [
    ...document.querySelectorAll<HTMLElement>('[role="dialog"] button'),
  ]
    .find(candidate => candidate.textContent?.trim() === label)
  if (!button)
    throw new Error(`No "${label}" button in the dialog`)
  return button
}

function inputWithId(id: string): HTMLInputElement {
  return inputs().find(input => input.id === id)!
}

async function dialogOpened() {
  await eventually(() => expect(conditionInputs()).toHaveLength(2))
  await flushPromises()
}

async function dialogClosed(open: Ref<boolean>) {
  await eventually(() => expect(open.value).toBe(false))
  await eventually(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
}

function makeCategory(displayName: string, tagValue: string): Category {
  return {
    id: crypto.randomUUID(),
    displayName,
    description: 'Old description',
    multiplier: 1,
    match: {
      all: [
        {
          is: { grouping: tagValue },
        },
      ],
    },
  }
}

/** Stores a set of two dimensions: `Openings` in the first one, `Endings` in the second. */
async function addSet() {
  const setId = await ContestService.addCategorySet('Konkurs')
  await ContestService.addDimension(setId, 'Second')
  const [first, second] = (await db.categorySets.get(setId))!.dimensions
  const openings = makeCategory('Openings', 'op')
  const endings = makeCategory('Endings', 'ed')
  openings.id = await ContestService.addCategoryToSet(setId, first.id, openings)
  endings.id = await ContestService.addCategoryToSet(setId, second.id, endings)
  const categorySet = (await db.categorySets.get(setId))!
  return { categorySet, openings, endings }
}

async function storedDimensions(setId: string) {
  return (await db.categorySets.get(setId))!.dimensions
}

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.spyOn(toast, 'error')
  await db.categorySets.clear()
  await db.trackOverlays.clear()
  await db.overlayFields.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('saving a category', () => {
  it('adds a new one to its dimension with the whole condition value', async () => {
    const { categorySet } = await addSet()
    const { open } = mountDialog(categorySet)

    open.value = true
    await dialogOpened()

    type(inputWithId('category-display-name'), 'Decade')
    type(conditionInputs()[0], 'decade')
    for (const typed of ['2', '20', '202', '2020'])
      type(conditionInputs()[1], typed)
    await flushPromises()

    buttonLabelled('Create').click()
    await dialogClosed(open)

    const [first, second] = await storedDimensions(categorySet.id)
    expect(first.categories.map(c => c.displayName)).toEqual(['Openings'])
    expect(second.categories.map(c => c.displayName)).toEqual(['Endings', 'Decade'])
    expect(second.categories[1]).toMatchObject({
      multiplier: 1,
      match: {
        all: [
          {
            is: { decade: '2020' },
          },
        ],
      },
    })
  })

  it('changes an edited one in place and clears an emptied description', async () => {
    const { categorySet, endings } = await addSet()
    const { open, editing } = mountDialog(categorySet)

    editing.value = endings
    open.value = true
    await dialogOpened()

    type(inputWithId('category-display-name'), 'Closings')
    type(inputWithId('category-description'), '')
    await flushPromises()

    buttonLabelled('Save').click()
    await dialogClosed(open)

    const { description: _, ...rest } = endings
    expect((await storedDimensions(categorySet.id))[1].categories).toEqual([
      { ...rest, displayName: 'Closings' },
    ])
  })

  it('refuses a name another dimension of the set already uses', async () => {
    const { categorySet, endings } = await addSet()
    const { open, editing } = mountDialog(categorySet)

    editing.value = endings
    open.value = true
    await dialogOpened()

    type(inputWithId('category-display-name'), ' Openings ')
    await flushPromises()
    buttonLabelled('Save').click()

    await eventually(() => expect(toast.error).toHaveBeenCalledWith('A category named "Openings" already exists in this set'))
    expect(open.value).toBe(true)
    expect(await storedDimensions(categorySet.id)).toEqual(categorySet.dimensions)
  })
})

describe('reopening the dialog', () => {
  it('starts from the conditions of the category being opened', async () => {
    const { categorySet, openings, endings } = await addSet()
    const { open, editing } = mountDialog(categorySet)

    editing.value = openings
    open.value = true
    await dialogOpened()
    expect(conditionInputs().map(input => input.value)).toEqual(['grouping', 'op'])

    open.value = false
    await dialogClosed(open)

    editing.value = endings
    open.value = true
    await dialogOpened()
    expect(conditionInputs().map(input => input.value)).toEqual(['grouping', 'ed'])
  })

  it('starts empty on a second "Add category" after an incomplete row was left behind', async () => {
    const { categorySet } = await addSet()
    const { open } = mountDialog(categorySet)

    open.value = true
    await dialogOpened()

    // Incomplete: the field alone leaves `match` null, so the dialog's reset writes null over null.
    type(conditionInputs()[0], 'grouping')
    await flushPromises()

    open.value = false
    await dialogClosed(open)

    open.value = true
    await dialogOpened()

    expect(conditionInputs().map(input => input.value)).toEqual(['', ''])
  })
})
