import type { PickerTile } from './pickerLayout'
import type { PickerCategory, PickerDimension, PickerRandomTile } from '@/pages/local/stores/categoryPicker'

/** What a category tile and a Random tile have in common besides their texts. */
export type PickerTileState = Pick<
  PickerCategory,
  'count' | 'unfilteredCount' | 'initialCount' | 'selected' | 'disabledReason'
>

const RANDOM_NAME = 'Random'

/**
 * With several dimensions a tile shows its multiplier, as points only exist once every dimension is
 * picked; with a single one the tile is the whole pick, so it shows what the round is worth.
 */
function formatBadge(isMulti: boolean, multiplier: number, points: number | undefined): string {
  return isMulti || points === undefined
    ? `×${multiplier}`
    : String(points)
}

export function toCategoryTile(category: PickerCategory, isMulti: boolean): PickerTile {
  return {
    name: category.displayName,
    description: category.description ?? '',
    badge: formatBadge(isMulti, category.multiplier, category.points),
    isRandom: false,
  }
}

export function toRandomTile(random: PickerRandomTile, isMulti: boolean): PickerTile {
  return {
    name: RANDOM_NAME,
    description: '',
    badge: formatBadge(isMulti, random.skipMultiplier, random.points),
    isRandom: true,
  }
}

/** The dimension's tiles in display order — what the layout has to find room for. */
export function getDimensionTiles(dimension: PickerDimension, isMulti: boolean): PickerTile[] {
  const categories = dimension.categories.map(category => toCategoryTile(category, isMulti))
  return dimension.random
    ? [
        toRandomTile(dimension.random, isMulti),
        ...categories,
      ]
    : categories
}

export function hasPick(dimension: PickerDimension): boolean {
  return dimension.random?.selected === true
    || dimension.categories.some(category => category.selected)
}

export function getPickLabel(dimension: PickerDimension): string {
  if (dimension.random?.selected)
    return RANDOM_NAME
  return dimension.categories.find(category => category.selected)?.displayName ?? 'Not picked'
}
