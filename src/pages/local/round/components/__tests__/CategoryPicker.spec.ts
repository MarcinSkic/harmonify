import type { VueWrapper } from '@vue/test-utils'
import type { PickBlockReason, PickerCategory, PickerDimension } from '@/pages/local/stores/localGame'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import CategoryPicker from '../CategoryPicker.vue'

let wrapper: VueWrapper | null = null

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function category(id: string, overrides: Partial<PickerCategory> = {}): PickerCategory {
  return {
    id,
    displayName: id,
    multiplier: 1,
    count: 3,
    initialCount: 5,
    selected: false,
    disabledReason: null,
    ...overrides,
  }
}

function mountPicker(
  dimensions: PickerDimension[],
  selection: { points?: number, reason?: PickBlockReason | 'incomplete' | null } = {},
) {
  wrapper = mount(CategoryPicker, {
    props: {
      dimensions,
      selectionPoints: selection.points,
      selectionBlockReason: selection.reason === undefined
        ? 'incomplete'
        : selection.reason,
      teams: [],
      currentTeamId: undefined,
    },
    // The header pieces reach for the game store; the picker's own behaviour does not need them.
    global: {
      stubs: { CheatInput: true, AddTeamInline: true, TeamTurnBar: true },
    },
    attachTo: document.body,
  })
  return wrapper
}

describe('categoryPicker', () => {
  describe('with a single dimension', () => {
    const dimensions: PickerDimension[] = [
      {
        id: 'dim',
        name: 'Categories',
        categories: [
          category('rock', { points: 15, multiplier: 1.5 }),
          category('pop', { points: 10, count: 0, disabledReason: 'no-tracks' }),
        ],
      },
    ]

    it('shows a card per category with the combination points', () => {
      const w = mountPicker(dimensions)

      expect(w.find('[data-testid="category-rock"]').text()).toContain('15')
      expect(w.find('[data-testid="play-combination"]').exists()).toBe(false)
    })

    it('selects and plays on one click', async () => {
      const w = mountPicker(dimensions)

      await w.find('[data-testid="category-rock"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['dim', 'rock'],
      ])
      expect(w.emitted('play')).toHaveLength(1)
    })

    it('ignores a click on a disabled category', async () => {
      const w = mountPicker(dimensions)

      await w.find('[data-testid="category-pop"]').trigger('click')

      expect(w.emitted('select')).toBeUndefined()
      expect(w.emitted('play')).toBeUndefined()
    })
  })

  describe('with several dimensions', () => {
    function dimensions(selected: { difficulty?: string, genre?: string } = {}): PickerDimension[] {
      return [
        {
          id: 'difficulty',
          name: 'Difficulty',
          categories: [
            category('Easy', { multiplier: 0.5, selected: selected.difficulty === 'Easy' }),
            category('Medium', { multiplier: 2, selected: selected.difficulty === 'Medium' }),
          ],
        },
        {
          id: 'genre',
          name: 'Genre',
          categories: [
            category('Series', { multiplier: 0.8, selected: selected.genre === 'Series' }),
            category('Action', { count: 0, disabledReason: 'no-tracks' }),
          ],
        },
      ]
    }

    it('shows a row of chips per dimension with multiplier and count', () => {
      const w = mountPicker(dimensions())

      expect(w.find('[data-testid="dimension-difficulty"]').text()).toContain('Difficulty')
      const medium = w.find('[data-testid="category-Medium"]')
      expect(medium.text()).toContain('×2')
      expect(medium.text()).toContain('3')
      expect(w.find('[data-testid="category-Action"]').attributes('disabled')).toBeDefined()
    })

    it('selects a chip in its dimension without playing', async () => {
      const w = mountPicker(dimensions())

      await w.find('[data-testid="category-Medium"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['difficulty', 'Medium'],
      ])
      expect(w.emitted('play')).toBeUndefined()
    })

    it('takes a pick back when its selected chip is clicked again', async () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium' }))

      await w.find('[data-testid="category-Medium"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['difficulty', null],
      ])
    })

    it('explains why play is unavailable while the selection is incomplete', () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium' }))

      expect(w.find('[data-testid="play-combination"]').attributes('disabled')).toBeDefined()
      expect(w.find('[data-testid="play-block-reason"]').text()).toBe('Pick one category in every dimension')
    })

    it('names the limit when it blocks the combination', () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium', genre: 'Series' }), { points: 80, reason: 'limit' })

      expect(w.find('[data-testid="play-combination"]').attributes('disabled')).toBeDefined()
      expect(w.find('[data-testid="play-block-reason"]').text()).toBe('This combination is blocked by the category limit')
    })

    it('labels play with the combination and its points and emits play', async () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium', genre: 'Series' }), { points: 80, reason: null })
      const play = w.find('[data-testid="play-combination"]')

      expect(play.text()).toContain('Play: Medium · Series =')
      expect(play.text()).toContain('80')
      expect(play.attributes('disabled')).toBeUndefined()
      expect(w.find('[data-testid="play-block-reason"]').exists()).toBe(false)

      await play.trigger('click')

      expect(w.emitted('play')).toHaveLength(1)
    })
  })
})
