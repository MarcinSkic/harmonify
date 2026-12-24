import type { VueWrapper } from '@vue/test-utils'
import type { PickBlockReason, PickerCategory, PickerDimension, PickerRandomTile } from '@/pages/local/stores/localGame'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { SKIP } from '@/pages/local/engine/categoryPool'
import CategoryPicker from '../CategoryPicker.vue'

const DESKTOP_WIDTH = window.innerWidth
const PHONE_WIDTH = 390

let wrapper: VueWrapper | null = null

function resizeWindow(width: number) {
  window.innerWidth = width
  window.dispatchEvent(new Event('resize'))
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  resizeWindow(DESKTOP_WIDTH)
})

function category(id: string, overrides: Partial<PickerCategory> = {}): PickerCategory {
  return {
    id,
    displayName: id,
    multiplier: 1,
    count: 3,
    unfilteredCount: 3,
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
      expect(play.text()).toBe('Pick Genre')
    })

    it('counts the missing picks when there are several', () => {
      const w = mountPicker(dimensions())

      expect(w.find('[data-testid="play-combination"]').text()).toBe('Pick 2 more')
    })

    it('shows the pick of every dimension under its name', () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium' }))

      expect(w.find('[data-testid="dimension-difficulty"] h3 + p').text()).toBe('Medium')
      expect(w.find('[data-testid="dimension-genre"] h3 + p').text()).toBe('Not picked')
    })

    it('clears every pick, and only dimensions with one', async () => {
      const w = mountPicker(dimensions({ difficulty: 'Medium' }))
      await w.find('[data-testid="clear-selection"]').trigger('click')
      expect(w.emitted('select')).toEqual([
        ['difficulty', null],
      ])

      await w.setProps({
        dimensions: dimensions({ difficulty: 'Medium', genre: 'Series' }),
      })
      await w.find('[data-testid="clear-selection"]').trigger('click')
      expect(w.emitted('select')?.slice(1)).toEqual([
        ['difficulty', null],
        ['genre', null],
      ])
      expect(w.emitted('play')).toBeUndefined()

      await w.setProps({
        dimensions: dimensions(),
      })
      expect(w.find('[data-testid="clear-selection"]').attributes('disabled')).toBeDefined()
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

    it('shows only the count narrowed by the other picks in the ring', () => {
      const [difficulty, genre] = dimensions({ genre: 'Series' })
      const w = mountPicker([
        {
          ...difficulty,
          categories: [
            category('Easy', { count: 2, unfilteredCount: 4 }),
          ],
        },
        genre,
      ])

      expect(w.find('[data-testid="category-Easy"] [data-testid="category-ring"]').text()).toBe('2')
    })

    it('shows a selected limit-blocked category as both', () => {
      const [difficulty, genre] = dimensions()
      const w = mountPicker([
        {
          ...difficulty,
          categories: [
            category('Hard', { description: 'Good luck', selected: true, disabledReason: 'limit' }),
          ],
        },
        genre,
      ])
      const hard = w.find('[data-testid="category-Hard"]')

      expect(hard.classes()).toEqual(expect.arrayContaining(['bg-primary', 'border-destructive']))
      expect(hard.find('[data-testid="limit-marker"]').exists()).toBe(true)
      expect(hard.attributes('title')).toBe('Blocked by the category limit\nGood luck')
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

  describe('on a phone', () => {
    function dimensions(selected: Record<string, string> = {}): PickerDimension[] {
      return ['a', 'b', 'c'].map(id => ({
        id,
        name: `Group ${id}`,
        optional: false,
        categories: [1, 2].map(n => category(`${id}${n}`, { selected: selected[id] === `${id}${n}` })),
      }))
    }

    function mountPhone(...args: Parameters<typeof mountPicker>) {
      resizeWindow(PHONE_WIDTH)
      return mountPicker(...args)
    }

    function getActiveTab(w: VueWrapper) {
      return w.find('[role="tab"][aria-selected="true"]').attributes('data-testid')
    }

    async function pick(w: VueWrapper, selected: Record<string, string>, id: string) {
      await w.find(`[data-testid="category-${id}"]`).trigger('click')
      await w.setProps({
        dimensions: dimensions({ ...selected, [id[0]]: id }),
      })
    }

    it('opens the first dimension without a pick, alone', () => {
      const w = mountPhone(dimensions({ a: 'a1' }))

      expect(getActiveTab(w)).toBe('dimension-tab-b')
      expect(w.findAll('[data-testid^="category-b"]')).toHaveLength(2)
      expect(w.find('[data-testid="category-a1"]').exists()).toBe(false)
    })

    it('shows the pick of every dimension on its tab and switches with it', async () => {
      const w = mountPhone(dimensions({ a: 'a1' }))
      const tab = w.find('[data-testid="dimension-tab-a"]')

      expect(tab.text()).toContain('Group a')
      expect(tab.text()).toContain('a1')
      expect(w.find('[data-testid="dimension-tab-c"]').text()).toContain('Not picked')
      await tab.trigger('mousedown', { button: 0 })

      expect(getActiveTab(w)).toBe('dimension-tab-a')
      expect(w.find('[data-testid="category-a1"]').exists()).toBe(true)
    })

    it('moves on to the next dimension without a pick, cyclically, and stays after the last', async () => {
      const w = mountPhone(dimensions({ b: 'b1' }))
      await w.find('[data-testid="dimension-tab-c"]').trigger('mousedown', { button: 0 })

      await pick(w, { b: 'b1' }, 'c1')
      expect(getActiveTab(w)).toBe('dimension-tab-a')

      await pick(w, { b: 'b1', c: 'c1' }, 'a2')
      expect(getActiveTab(w)).toBe('dimension-tab-a')
      expect(w.emitted('select')).toEqual([
        ['c', 'c1'],
        ['a', 'a2'],
      ])
    })

    it('stays when a pick is taken back', async () => {
      const w = mountPhone(dimensions({ b: 'b1' }))
      await w.find('[data-testid="dimension-tab-b"]').trigger('mousedown', { button: 0 })

      await w.find('[data-testid="category-b1"]').trigger('click')
      await w.setProps({
        dimensions: dimensions(),
      })

      expect(w.emitted('select')).toEqual([
        ['b', null],
      ])
      expect(getActiveTab(w)).toBe('dimension-tab-b')
    })

    it('returns to the first dimension after Clear', async () => {
      const w = mountPhone(dimensions({ a: 'a1', b: 'b1' }))
      // Chosen by hand: a step nobody chose would follow the picks back to the first one by itself.
      await w.find('[data-testid="dimension-tab-c"]').trigger('mousedown', { button: 0 })
      expect(getActiveTab(w)).toBe('dimension-tab-c')

      await w.find('[data-testid="clear-selection"]').trigger('click')
      await w.setProps({
        dimensions: dimensions(),
      })

      expect(getActiveTab(w)).toBe('dimension-tab-a')
    })

    describe('focus', () => {
      function getTile(w: VueWrapper, id: string) {
        return w.find<HTMLElement>(`[data-testid="category-${id}"]`)
      }

      it('moves to the first enabled tile of the next dimension', async () => {
        const [a, b, c] = dimensions()
        const w = mountPhone([
          a,
          {
            ...b,
            categories: [
              category('b1', { count: 0, disabledReason: 'no-tracks' }),
              category('b2'),
            ],
          },
          c,
        ])
        getTile(w, 'a1').element.focus()
        await getTile(w, 'a1').trigger('keydown', { key: 'Enter' })
        await nextTick()

        expect(document.activeElement).toBe(getTile(w, 'b2').element)
      })

      it('moves to the tab when the next dimension has no enabled tile', async () => {
        const [a, b, c] = dimensions()
        const w = mountPhone([
          a,
          {
            ...b,
            categories: [
              category('b1', { count: 0, disabledReason: 'no-tracks' }),
            ],
          },
          c,
        ])
        getTile(w, 'a1').element.focus()
        await getTile(w, 'a1').trigger('keydown', { key: 'Enter' })
        await nextTick()

        expect(document.activeElement).toBe(w.find('[data-testid="dimension-tab-b"]').element)
      })

      it('stays where it is when it was not in the list', async () => {
        const w = mountPhone(dimensions({ a: 'a1' }))
        const clear = w.find<HTMLElement>('[data-testid="clear-selection"]')
        clear.element.focus()
        await getTile(w, 'b1').trigger('click')
        await nextTick()

        expect(getActiveTab(w)).toBe('dimension-tab-c')
        expect(document.activeElement).toBe(clear.element)
      })
    })

    it('plays a single dimension at once, without tabs, Play or Clear', async () => {
      const w = mountPhone([dimensions()[0]])

      expect(w.find('[role="tab"]').exists()).toBe(false)
      expect(w.find('[data-testid="play-combination"]').exists()).toBe(false)
      expect(w.find('[data-testid="clear-selection"]').exists()).toBe(false)
      await w.find('[data-testid="category-a1"]').trigger('click')

      expect(w.emitted('select')).toEqual([
        ['a', 'a1'],
      ])
      expect(w.emitted('play')).toHaveLength(1)
    })

    it('switches to columns when the window grows', async () => {
      const w = mountPhone(dimensions())
      resizeWindow(DESKTOP_WIDTH)
      await nextTick()

      expect(w.find('[role="tab"]').exists()).toBe(false)
      expect(w.findAll('[data-testid^="dimension-"]')).toHaveLength(3)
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
