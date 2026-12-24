import type { VueWrapper } from '@vue/test-utils'
import type { PickBlockReason, PickerCategory, PickerDimension, PickerRandomTile } from '@/pages/local/stores/localGame'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { SKIP } from '@/pages/local/engine/categoryPool'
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
    unfilteredCount: 3,
    narrowed: false,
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
        optional: false,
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

    it('plays from the keyboard and is no toggle', async () => {
      const w = mountPicker(dimensions)
      const rock = w.find('[data-testid="category-rock"]')

      expect(rock.attributes('tabindex')).toBe('0')
      expect(rock.attributes('aria-pressed')).toBeUndefined()
      expect(w.find('[data-testid="category-pop"]').attributes('tabindex')).toBe('-1')
      await rock.trigger('keydown', { key: 'Enter' })

      expect(w.emitted('select')).toEqual([
        ['dim', 'rock'],
      ])
      expect(w.emitted('play')).toHaveLength(1)
    })
  })

  describe('with several dimensions', () => {
    function dimensions(selected: { difficulty?: string, genre?: string } = {}): PickerDimension[] {
      return [
        {
          id: 'difficulty',
          name: 'Difficulty',
          optional: false,
          categories: [
            category('Easy', { multiplier: 0.5, selected: selected.difficulty === 'Easy' }),
            category('Medium', { multiplier: 2, points: 80, selected: selected.difficulty === 'Medium' }),
            category('Hard', { multiplier: 3, disabledReason: 'limit' }),
          ],
        },
        {
          id: 'genre',
          name: 'Genre',
          optional: false,
          categories: [
            category('Series', { multiplier: 0.8, selected: selected.genre === 'Series' }),
            category('Action', { count: 0, disabledReason: 'no-tracks' }),
          ],
        },
      ]
    }

    it('shows a card per category with its multiplier, grouped by dimension', () => {
      const w = mountPicker(dimensions())

      const difficulty = w.find('[data-testid="dimension-difficulty"]')
      expect(difficulty.text()).toContain('Difficulty')
      const medium = difficulty.find('[data-testid="category-Medium"]')
      // The multiplier, not the points the store already knows for a completing pick.
      expect(medium.text()).toContain('×2')
      expect(medium.text()).not.toContain('80')
      expect(medium.find('[data-testid="ring-count"]').text()).toBe('3')
      expect(w.find('[data-testid="category-Action"]').attributes('aria-disabled')).toBe('true')
    })

    it('selects a card in its dimension without playing', async () => {
      const w = mountPicker(dimensions())

      await w.find('[data-testid="category-Medium"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['difficulty', 'Medium'],
      ])
      expect(w.emitted('play')).toBeUndefined()
    })

    it('takes a pick back when its selected card is clicked again', async () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium' }))

      expect(w.find('[data-testid="category-Medium"]').attributes('aria-pressed')).toBe('true')
      await w.find('[data-testid="category-Medium"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['difficulty', null],
      ])
    })

    it('ignores a click on a category without tracks', async () => {
      const w = mountPicker(dimensions())

      await w.find('[data-testid="category-Action"]').trigger('click')

      expect(w.emitted('select')).toBeUndefined()
    })

    it('toggles a pick with Space and Enter', async () => {
      const w = mountPicker(dimensions({ genre: 'Series' }))

      await w.find('[data-testid="category-Medium"]').trigger('keydown', { key: ' ' })
      await w.find('[data-testid="category-Series"]').trigger('keydown', { key: 'Enter' })

      expect(w.emitted('select')).toEqual([
        ['difficulty', 'Medium'],
        ['genre', null],
      ])
      expect(w.emitted('play')).toBeUndefined()
    })

    it('keeps a limit-blocked category selectable, with a marker', async () => {
      const w = mountPicker(dimensions())
      const hard = w.find('[data-testid="category-Hard"]')

      expect(hard.find('[data-testid="limit-marker"]').exists()).toBe(true)
      await hard.trigger('click')

      expect(w.emitted('select')).toEqual([
        ['difficulty', 'Hard'],
      ])
    })

    it('labels the disabled play button with what is missing while the selection is incomplete', () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium' }))
      const play = w.find('[data-testid="play-combination"]')

      expect(play.attributes('disabled')).toBeDefined()
      expect(play.text()).toBe('Pick a category or Random in every dimension')
      expect(w.find('[data-testid="play-block-reason"]').exists()).toBe(false)
    })

    it.each([
      ['limit', 'This combination is blocked by the category limit'],
      ['no-tracks', 'No tracks left for this combination'],
    ] as const)('labels the disabled play button with the %s block', (reason, label) => {
      const w = mountPicker(dimensions({ difficulty: 'Medium', genre: 'Series' }), { points: 80, reason })
      const play = w.find('[data-testid="play-combination"]')

      expect(play.attributes('disabled')).toBeDefined()
      expect(play.text()).toBe(label)
    })

    it('labels play with the points alone and emits play', async () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium', genre: 'Series' }), { points: 80, reason: null })
      const play = w.find('[data-testid="play-combination"]')

      expect(play.text()).toContain('Play')
      expect(play.text()).toContain('80')
      expect(play.text()).not.toContain('Medium')
      expect(play.text()).not.toContain('Series')
      expect(play.attributes('disabled')).toBeUndefined()

      await play.trigger('click')

      expect(w.emitted('play')).toHaveLength(1)
    })

    it('shows the unfiltered count under a narrowed category', () => {
      const [difficulty, genre] = dimensions({ genre: 'Series' })
      const w = mountPicker([
        {
          ...difficulty,
          categories: [
            category('Easy', { count: 2, unfilteredCount: 4, narrowed: true }),
          ],
        },
        genre,
      ])
      const easy = w.find('[data-testid="category-Easy"]')

      expect(easy.find('[data-testid="ring-count"]').text()).toBe('2')
      expect(easy.find('[data-testid="ring-unfiltered"]').text()).toBe('4')
      expect(w.find('[data-testid="category-Series"] [data-testid="ring-unfiltered"]').exists()).toBe(false)
    })

    it('paints a limit-blocked category red', () => {
      const w = mountPicker(dimensions())
      const hard = w.find('[data-testid="category-Hard"]')

      expect(hard.classes()).toContain('border-destructive')
      expect(hard.classes()).toContain('bg-destructive/10')
      expect(hard.find('[data-testid="limit-marker"]').classes()).toContain('text-destructive')
      expect(w.find('[data-testid="category-Easy"]').classes()).not.toContain('border-destructive')
    })
  })

  describe('random tiles', () => {
    function random(overrides: Partial<PickerRandomTile> = {}): PickerRandomTile {
      return {
        count: 4,
        unfilteredCount: 4,
        narrowed: false,
        initialCount: 6,
        skipMultiplier: 1.3,
        selected: false,
        disabledReason: null,
        ...overrides,
      }
    }

    function dimensions(popularity: Partial<PickerRandomTile> = {}): PickerDimension[] {
      return [
        {
          id: 'decade',
          name: 'Decade',
          optional: false,
          categories: [
            category('80s'),
          ],
        },
        {
          id: 'popularity',
          name: 'Popularity',
          optional: true,
          random: random(popularity),
          categories: [
            category('Popular', { multiplier: 0.7 }),
            category('Unpopular', { multiplier: 1.3 }),
          ],
        },
      ]
    }

    it('puts a Random tile first in an optional dimension only', () => {
      const w = mountPicker(dimensions())
      const popularity = w.find('[data-testid="dimension-popularity"]')
      const tiles = popularity.findAll('[role="button"]')

      expect(tiles[0].attributes('data-testid')).toBe('random-popularity')
      expect(tiles[0].text()).toContain('Random')
      expect(tiles[0].text()).toContain('×1.3')
      expect(tiles[0].classes()).toContain('border-dashed')
      expect(tiles[0].find('[data-testid="ring-count"]').text()).toBe('4')
      expect(w.find('[data-testid="dimension-decade"] [data-testid^="random-"]').exists()).toBe(false)
    })

    it('toggles Random in its dimension without playing', async () => {
      const w = mountPicker(dimensions())

      await w.find('[data-testid="random-popularity"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['popularity', SKIP],
      ])
      expect(w.emitted('play')).toBeUndefined()
    })

    it('takes a selected Random back, and ignores one without tracks', async () => {
      const selected = mountPicker(dimensions({ selected: true }))
      expect(selected.find('[data-testid="random-popularity"]').attributes('aria-pressed')).toBe('true')
      await selected.find('[data-testid="random-popularity"]').trigger('click')
      expect(selected.emitted('select')).toEqual([
        ['popularity', null],
      ])
      selected.unmount()

      const empty = mountPicker(dimensions({ count: 0, disabledReason: 'no-tracks' }))
      await empty.find('[data-testid="random-popularity"]').trigger('click')
      expect(empty.emitted('select')).toBeUndefined()
    })

    it('keeps a limit-blocked Random selectable and red', async () => {
      const w = mountPicker(dimensions({ disabledReason: 'limit' }))
      const tile = w.find('[data-testid="random-popularity"]')

      expect(tile.classes()).toContain('border-destructive')
      expect(tile.find('[data-testid="limit-marker"]').exists()).toBe(true)
      await tile.trigger('click')

      expect(w.emitted('select')).toEqual([
        ['popularity', SKIP],
      ])
    })

    it('plays at once with a single optional dimension, showing the points', async () => {
      const [, popularity] = dimensions({ points: 13 })
      const w = mountPicker([popularity])
      const tile = w.find('[data-testid="random-popularity"]')

      expect(w.findAll('[role="button"]')[0].attributes('data-testid')).toBe('random-popularity')
      expect(tile.text()).toContain('13')
      await tile.trigger('click')

      expect(w.emitted('select')).toEqual([
        ['popularity', SKIP],
      ])
      expect(w.emitted('play')).toHaveLength(1)
    })
  })

  it('shows a limit-blocked category red but not clickable with a single dimension', async () => {
    const w = mountPicker([
      {
        id: 'dim',
        name: 'Categories',
        optional: false,
        categories: [
          category('rock', { points: 10, disabledReason: 'limit' }),
        ],
      },
    ])
    const rock = w.find('[data-testid="category-rock"]')

    expect(rock.classes()).toContain('border-destructive')
    expect(rock.find('[data-testid="limit-marker"]').exists()).toBe(true)
    await rock.trigger('click')

    expect(w.emitted('select')).toBeUndefined()
  })
})
