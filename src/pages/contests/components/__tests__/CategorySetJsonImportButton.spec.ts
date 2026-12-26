import type { VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import CategorySetJsonImportButton from '../CategorySetJsonImportButton.vue'
import { eventually } from './eventually'

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))
vi.mock('vue-sonner', async importOriginal => ({
  ...await importOriginal<typeof import('vue-sonner')>(),
  toast,
}))

let wrapper: VueWrapper | null = null

async function importFile(content: unknown) {
  wrapper = mount(CategorySetJsonImportButton)
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    value: [
      new File([
        JSON.stringify(content),
      ], 'sets.json', { type: 'application/json' }),
    ],
    configurable: true,
  })
  await input.trigger('change')
}

const VALID_SET = {
  name: 'Konkurs',
  dimensions: [
    { name: 'Categories', categories: [] },
  ],
}

beforeEach(async () => {
  vi.clearAllMocks()
  await db.categorySets.clear()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('importing a set file', () => {
  it('imports the valid sets and names the skipped ones', async () => {
    await importFile([
      VALID_SET,
      {
        ...VALID_SET,
        name: 'Old',
        dimensions: [
          {
            name: 'Categories',
            categories: ['Easy'],
          },
        ],
      },
    ])

    await eventually(() => expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/^Skipped 1 entry: #1: .*"Easy"/)))
    expect(toast.success).toHaveBeenCalledWith('Imported 1 sets (1 created, 0 replaced)')
    expect((await db.categorySets.toArray()).map(set => set.name)).toEqual(['Konkurs'])
  })

  it('does not report success when every set of the file was skipped', async () => {
    await importFile([
      { name: 'Broken' },
    ])

    await eventually(() => expect(toast.warning).toHaveBeenCalled())
    expect(toast.success).not.toHaveBeenCalled()
  })
})
