import type { CategoryDimension } from '@/db/schemas'
import { shallowRef } from 'vue'

/** Marks a drag as one of our categories, telling it apart from files, text and other pages. */
const DRAG_TYPE = 'application/x-harmonify-category'

interface DropSpot {
  /** Position of the tile the category would land next to. */
  tile: number
  side: 'before' | 'after'
}

interface DropTarget {
  dimensionId: string
  /** `null` in a dimension without categories. */
  spot: DropSpot | null
  /** Where the category goes, counted once it has left its old place. */
  index: number
}

/**
 * The tile of a wrapping grid nearest to the pointer, and the side of it the pointer is on. Works
 * from the whole grid rather than the tile under the pointer, so gaps and empty cells count too.
 */
export function dropSpotAt(tiles: Array<Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>>, x: number, y: number): DropSpot | null {
  if (tiles.length === 0)
    return null

  // "Add category" may stand in a row of its own, which still means the end.
  const last = tiles[tiles.length - 1]
  if (y >= last.top + last.height)
    return { tile: tiles.length - 1, side: 'after' }

  const rowTop = (tiles.filter(tile => tile.top <= y).at(-1) ?? tiles[0]).top
  const row = tiles
    .map(({ left, top, width }, index) => ({
      index,
      left,
      top,
      width,
    }))
    .filter(tile => Math.abs(tile.top - rowTop) < 1)
  const nearest = row.filter(tile => tile.left <= x).at(-1) ?? row[0]
  return {
    tile: nearest.index,
    side: x < nearest.left + nearest.width / 2
      ? 'before'
      : 'after',
  }
}

function tilesOf(event: DragEvent): DOMRect[] {
  return Array.from(
    (event.currentTarget as HTMLElement).querySelectorAll('[data-category-id]'),
    element => element.getBoundingClientRect(),
  )
}

export type CategoryDrag = ReturnType<typeof useCategoryDrag>

/**
 * Drags categories within and between the dimensions of one contest with the browser's own drag and
 * drop. `start` and `end` belong on the element of a category, marked with `data-category-id`; the
 * rest on the element holding all of a dimension's.
 */
export function useCategoryDrag(
  dimensions: () => CategoryDimension[],
  move: (categoryId: string, dimensionId: string, index: number) => void,
) {
  const draggedId = shallowRef<string | null>(null)
  /** `null` also where dropping would change nothing. */
  const target = shallowRef<DropTarget | null>(null)

  function start(event: DragEvent, categoryId: string) {
    // Something inside the tile, e.g. selected text, rather than the tile itself.
    if (event.target !== event.currentTarget || !event.dataTransfer)
      return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(DRAG_TYPE, categoryId)
    draggedId.value = categoryId
  }

  function over(event: DragEvent, dimensionId: string) {
    // The type alone would also let in a category dragged from another tab.
    if (!draggedId.value || !event.dataTransfer?.types.includes(DRAG_TYPE))
      return
    // Without this the browser refuses the drop.
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'

    const spot = dropSpotAt(tilesOf(event), event.clientX, event.clientY)
    const slot = spot
      ? spot.tile + (spot.side === 'after'
        ? 1
        : 0)
      : 0
    const from = dimensions()
      .find(d => d.id === dimensionId)
      ?.categories
      .findIndex(c => c.id === draggedId.value) ?? -1
    const index = from !== -1 && slot > from
      ? slot - 1
      : slot
    target.value = index === from
      ? null
      : { dimensionId, spot, index }
  }

  function leave(event: DragEvent) {
    // Also fired on the way from one child to another.
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null))
      target.value = null
  }

  function end() {
    draggedId.value = null
    target.value = null
  }

  function drop(event: DragEvent, dimensionId: string) {
    over(event, dimensionId)
    const categoryId = draggedId.value
    const place = target.value
    // Not left to `dragend`: moving to another dimension removes the element it would fire on.
    end()
    if (categoryId && place)
      move(categoryId, place.dimensionId, place.index)
  }

  return {
    draggedId,
    target,
    start,
    over,
    leave,
    drop,
    end,
  }
}
