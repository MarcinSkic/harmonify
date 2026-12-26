import type { CategoryDimension } from '@/db/schemas'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dropSpotAt, useCategoryDrag } from '../useCategoryDrag'

const WIDTH = 100
const HEIGHT = 50
const GAP = 10
const COLUMNS = 3

/** Tiles of a grid three columns wide, as the browser would lay them out. */
function rectOf(index: number) {
  const left = (index % COLUMNS) * (WIDTH + GAP)
  const top = Math.floor(index / COLUMNS) * (HEIGHT + GAP)
  return {
    left,
    top,
    width: WIDTH,
    height: HEIGHT,
  } as DOMRect
}

describe('dropSpotAt', () => {
  const tiles = [0, 1, 2, 3].map(rectOf)

  it.each([
    [
      'the left half of a tile',
      120,
      20,
      1,
      'before',
    ],
    [
      'the right half of a tile',
      190,
      20,
      1,
      'after',
    ],
    [
      'the right half of the last tile of a row',
      310,
      20,
      2,
      'after',
    ],
    [
      'a gap between tiles',
      215,
      20,
      1,
      'after',
    ],
    [
      'a gap between rows',
      20,
      55,
      0,
      'before',
    ],
    ['the second row', 20, 70, 3, 'before'],
    [
      'the empty rest of the last row',
      300,
      90,
      3,
      'after',
    ],
    [
      'the space above the grid',
      20,
      -30,
      0,
      'before',
    ],
    [
      'the space left of the grid',
      -5,
      70,
      3,
      'before',
    ],
  ] as const)('finds %s', (_, x, y, tile, side) => {
    expect(dropSpotAt(tiles, x, y)).toEqual({ tile, side })
  })

  it('ends after the last tile when "Add category" stands in a row of its own', () => {
    const fullRows = [0, 1, 2, 3, 4, 5].map(rectOf)
    const { left, top, width, height } = rectOf(6)
    expect(dropSpotAt(fullRows, left + width * 0.2, top + height / 2)).toEqual({ tile: 5, side: 'after' })
    // Already in the gap above it.
    expect(dropSpotAt(fullRows, left, top - 1)).toEqual({ tile: 5, side: 'after' })
  })

  it('has no spot in an empty grid', () => {
    expect(dropSpotAt([], 10, 10)).toBeNull()
  })
})

describe('useCategoryDrag', () => {
  const move = vi.fn<(categoryId: string, dimensionId: string, index: number) => void>()

  beforeEach(() => {
    move.mockClear()
  })

  function dimension(id: string, categoryIds: string[]): CategoryDimension {
    return {
      id,
      name: id,
      optional: false,
      skipMultiplier: 1,
      categories: categoryIds.map(categoryId => ({
        id: categoryId,
        displayName: categoryId,
        multiplier: 1,
        match: {
          all: [
            {
              is: { grouping: categoryId },
            },
          ],
        },
      })),
    }
  }

  /** jsdom has neither `DragEvent` nor a layout, so both are put together by hand. */
  function setUp() {
    const dimensions = [
      dimension('first', ['a', 'b', 'c']),
      dimension('second', ['x']),
      dimension('empty', []),
    ]
    const drag = useCategoryDrag(() => dimensions, move)
    const transfer = {
      data: new Map<string, string>(),
      get types() {
        return [
          ...this.data.keys(),
        ]
      },
      setData(type: string, value: string) {
        this.data.set(type, value)
      },
    }

    function fire(element: HTMLElement, type: string, listener: (event: DragEvent) => void, init: object = {}) {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer: transfer, ...init })
      element.addEventListener(type, listener as EventListener, { once: true })
      element.dispatchEvent(event)
      return event
    }

    const sections = new Map(dimensions.map(({ id, categories }) => {
      const section = document.createElement('section')
      section.append(...categories.map((category, index) => {
        const tile = document.createElement('div')
        tile.dataset.categoryId = category.id
        tile.getBoundingClientRect = () => rectOf(index)
        return tile
      }))
      return [id, section]
    }))

    return {
      drag,
      sections,
      fire,
      start: (id: string) => fire(document.createElement('div'), 'dragstart', event => drag.start(event, id)),
      over: (id: string, x: number) => fire(sections.get(id)!, 'dragover', event => drag.over(event, id), { clientX: x, clientY: 20 }),
      drop: (id: string, x: number) => fire(sections.get(id)!, 'drop', event => drag.drop(event, id), { clientX: x, clientY: 20 }),
    }
  }

  // The tiles of `first` start at 0, 110 and 220.
  it.each([
    [
      'forward, past the next one',
      'a',
      'first',
      190,
      1,
    ],
    [
      'forward, in front of the last one',
      'a',
      'first',
      230,
      1,
    ],
    [
      'forward, to the end',
      'a',
      'first',
      310,
      2,
    ],
    [
      'back, to the start',
      'c',
      'first',
      10,
      0,
    ],
    [
      'back, behind the first one',
      'c',
      'first',
      90,
      1,
    ],
    [
      'in front of one of another dimension',
      'a',
      'second',
      10,
      0,
    ],
    [
      'behind one of another dimension',
      'a',
      'second',
      90,
      1,
    ],
    [
      'into an empty dimension',
      'a',
      'empty',
      90,
      0,
    ],
  ])('moves %s', (_, categoryId, dimensionId, x, index) => {
    const { drag, start, over, drop } = setUp()

    start(categoryId)
    expect(over(dimensionId, x).defaultPrevented).toBe(true)
    expect(drag.target.value).toMatchObject({ dimensionId, index })
    drop(dimensionId, x)

    expect(move.mock.calls).toEqual([
      [categoryId, dimensionId, index],
    ])
    expect(drag.draggedId.value).toBeNull()
    expect(drag.target.value).toBeNull()
  })

  it.each([
    ['itself', 120],
    ['the far side of the one before', 90],
    ['the near side of the one after', 230],
  ])('writes nothing when dropped in place, on %s', (_, x) => {
    const { drag, start, over, drop } = setUp()

    start('b')
    over('first', x)
    expect(drag.target.value).toBeNull()
    // Still ours: left alone, the browser would treat the drop its own way.
    expect(drop('first', x).defaultPrevented).toBe(true)

    expect(move).not.toHaveBeenCalled()
    expect(drag.draggedId.value).toBeNull()
  })

  it('ignores a drag it did not start', () => {
    const { drag, start, over, drop, fire, sections } = setUp()
    const isForeign = {
      dataTransfer: {
        types: ['Files'],
      },
      clientX: 90,
      clientY: 20,
    }

    // Of another tab: the right type, but nothing dragged here.
    expect(over('second', 90).defaultPrevented).toBe(false)
    drop('second', 90)

    // Files, even if a drag of ours never reported its end.
    start('a')
    const event = fire(sections.get('second')!, 'drop', e => drag.drop(e, 'second'), isForeign)
    expect(event.defaultPrevented).toBe(false)

    expect(move).not.toHaveBeenCalled()
  })

  it('ignores a drag of something inside a tile', () => {
    const { drag, fire } = setUp()
    const tile = document.createElement('div')
    const text = tile.appendChild(document.createElement('span'))

    tile.addEventListener('dragstart', event => drag.start(event as DragEvent, 'a'))
    fire(text, 'dragstart', () => {})

    expect(drag.draggedId.value).toBeNull()
  })

  it('takes the marker away outside the dimension and everything at the end of the drag', () => {
    const { drag, start, over, fire, sections } = setUp()
    const section = sections.get('second')!

    start('a')
    over('second', 90)
    fire(section, 'dragleave', drag.leave, { relatedTarget: section.firstChild })
    expect(drag.target.value).not.toBeNull()
    fire(section, 'dragleave', drag.leave, { relatedTarget: document.body })
    expect(drag.target.value).toBeNull()
    expect(drag.draggedId.value).toBe('a')

    over('second', 90)
    drag.end()
    expect(drag.target.value).toBeNull()
    expect(drag.draggedId.value).toBeNull()
  })
})
