import type { VueWrapper } from '@vue/test-utils'
import type { Ref } from 'vue'
import type { Contest } from '@/db/schemas'
import type { Category } from '@/engine'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, shallowRef } from 'vue'
import { toast } from 'vue-sonner'
import { Select } from '@/components/ui/select'
import { db } from '@/db'
import { ContestService } from '@/services'
import CategoryEditDialog from '../CategoryEditDialog.vue'
import { eventually } from './eventually'

let wrapper: VueWrapper | null = null

interface Harness {
  open: Ref<boolean>
  editing: Ref<Category | null>
}

/** Mirrors how `ContestDimensionSection` drives the dialog: an `open` flag and the category being edited. */
function mountDialog(contest: Contest, dimension = 1): Harness {
  const open = ref(false)
  const editing = shallowRef<Category | null>(null)

  const Host = defineComponent({
    setup() {
      return () => h(CategoryEditDialog, {
        'open': open.value,
        'contest': contest,
        'dimensionId': contest.dimensions[dimension].id,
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

/** Stores a contest of two dimensions: `Openings` in the first one, `Endings` in the second. */
async function addContest() {
  const contestId = await ContestService.addContest('Konkurs')
  await ContestService.addDimension(contestId, 'Second')
  const [first, second] = (await db.contests.get(contestId))!.dimensions
  const openings = makeCategory('Openings', 'op')
  const endings = makeCategory('Endings', 'ed')
  openings.id = await ContestService.addCategory(contestId, first.id, openings)
  endings.id = await ContestService.addCategory(contestId, second.id, endings)
  const contest = (await db.contests.get(contestId))!
  return { contest, openings, endings }
}

async function storedDimensions(contestId: string) {
  return (await db.contests.get(contestId))!.dimensions
}

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.spyOn(toast, 'error')
  await db.contests.clear()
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
    const { contest } = await addContest()
    const { open } = mountDialog(contest)

    open.value = true
    await dialogOpened()

    type(inputWithId('category-display-name'), 'Decade')
    type(conditionInputs()[0], 'decade')
    for (const typed of ['2', '20', '202', '2020'])
      type(conditionInputs()[1], typed)
    await flushPromises()

    buttonLabelled('Create').click()
    await dialogClosed(open)

    const [first, second] = await storedDimensions(contest.id)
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
    const { contest, endings } = await addContest()
    const { open, editing } = mountDialog(contest)

    editing.value = endings
    open.value = true
    await dialogOpened()

    type(inputWithId('category-display-name'), 'Closings')
    type(inputWithId('category-description'), '')
    await flushPromises()

    buttonLabelled('Save').click()
    await dialogClosed(open)

    const { description: _, ...rest } = endings
    expect((await storedDimensions(contest.id))[1].categories).toEqual([
      { ...rest, displayName: 'Closings' },
    ])
  })

  it('refuses a name another dimension of the contest already uses', async () => {
    const { contest, endings } = await addContest()
    const { open, editing } = mountDialog(contest)

    editing.value = endings
    open.value = true
    await dialogOpened()

    type(inputWithId('category-display-name'), ' Openings ')
    await flushPromises()
    buttonLabelled('Save').click()

    await eventually(() => expect(toast.error).toHaveBeenCalledWith('A category named "Openings" already exists in this contest'))
    expect(open.value).toBe(true)
    expect(await storedDimensions(contest.id)).toEqual(contest.dimensions)
  })
})

describe('choosing the dimension', () => {
  /** The select of the dimension; the ones of the condition rows come before it. */
  function dimensionSelect() {
    return wrapper!.findAllComponents(Select).at(-1)!
  }

  it('moves an edited category along with its other changes', async () => {
    const { contest, endings } = await addContest()
    const { open, editing } = mountDialog(contest)

    editing.value = endings
    open.value = true
    await dialogOpened()
    expect(dimensionSelect().props('modelValue')).toBe(contest.dimensions[1].id)

    dimensionSelect().vm.$emit('update:modelValue', contest.dimensions[0].id)
    type(inputWithId('category-display-name'), 'Closings')
    await flushPromises()
    buttonLabelled('Save').click()
    await dialogClosed(open)

    expect((await storedDimensions(contest.id)).map(d => d.categories.map(c => c.displayName))).toEqual([
      ['Openings', 'Closings'],
      [],
    ])
  })

  it('adds a new category to the chosen one and starts from its own again', async () => {
    const { contest } = await addContest()
    const { open } = mountDialog(contest)

    open.value = true
    await dialogOpened()
    dimensionSelect().vm.$emit('update:modelValue', contest.dimensions[0].id)
    type(inputWithId('category-display-name'), 'OST')
    type(conditionInputs()[0], 'grouping')
    type(conditionInputs()[1], 'ost')
    await flushPromises()
    buttonLabelled('Create').click()
    await dialogClosed(open)

    expect((await storedDimensions(contest.id))[0].categories.map(c => c.displayName)).toEqual(['Openings', 'OST'])

    open.value = true
    await dialogOpened()
    expect(dimensionSelect().props('modelValue')).toBe(contest.dimensions[1].id)
  })

  it('is not offered in a contest with one dimension', async () => {
    const { contest } = await addContest()
    const { open } = mountDialog({
      ...contest,
      dimensions: [contest.dimensions[1]],
    }, 0)

    open.value = true
    await dialogOpened()

    expect(document.querySelector('#category-dimension')).toBeNull()
    expect(inputWithId('category-multiplier')).toBeDefined()
  })
})

describe('reopening the dialog', () => {
  it('starts from the conditions of the category being opened', async () => {
    const { contest, openings, endings } = await addContest()
    const { open, editing } = mountDialog(contest)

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
    const { contest } = await addContest()
    const { open } = mountDialog(contest)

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
