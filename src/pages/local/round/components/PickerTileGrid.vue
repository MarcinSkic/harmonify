<script setup lang="ts">
import type { PickerLayout } from '../pickerLayout'
import type { PickerTileState } from '../pickerTiles'
import type { PickerDimension } from '@/pages/local/stores/localGame'
import { SKIP } from '@/pages/local/engine/categoryPool'
import { toCategoryTile, toRandomTile } from '../pickerTiles'
import PickerTileCard from './PickerTileCard.vue'

/** The tiles of one dimension, and the rules of which of them react to a click. */
const props = defineProps<{
  dimension: PickerDimension
  layout: PickerLayout
  columns: number
  /** Px between tiles; must be the gap `layout` was computed with. */
  gap: number
  /** One of several dimensions: clicking toggles a pick rather than playing at once. */
  isMulti: boolean
}>()

const emit = defineEmits<{
  /** A category id, `SKIP` for the Random tile, or `null` when the pick is taken back. */
  select: [value: string | null]
}>()

// With several dimensions a limit-blocked tile stays selectable: a pick in another one may still
// lift the block. A selected tile must always be clickable, or it could not be taken back.
function isDisabled(tile: PickerTileState): boolean {
  return props.isMulti
    ? tile.disabledReason === 'no-tracks' && !tile.selected
    : tile.disabledReason !== null
}

function handleClick(value: string, tile: PickerTileState) {
  if (isDisabled(tile))
    return
  emit('select', props.isMulti && tile.selected
    ? null
    : value)
}
</script>

<template>
  <div
    class="grid"
    :style="{
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      gridAutoRows: `${layout.rowHeight}px`,
      gap: `${gap}px`,
    }"
  >
    <!-- Dashed, so leaving the dimension to chance never reads as one more category. -->
    <PickerTileCard
      v-if="dimension.random"
      class="border-dashed"
      :tile="toRandomTile(dimension.random, isMulti)"
      :state="dimension.random"
      :layout="layout"
      :toggle="isMulti"
      :disabled="isDisabled(dimension.random)"
      :data-testid="`random-${dimension.id}`"
      @click="handleClick(SKIP, dimension.random)"
    />
    <PickerTileCard
      v-for="category in dimension.categories"
      :key="category.id"
      :tile="toCategoryTile(category, isMulti)"
      :state="category"
      :layout="layout"
      :toggle="isMulti"
      :disabled="isDisabled(category)"
      :data-testid="`category-${category.id}`"
      @click="handleClick(category.id, category)"
    />
  </div>
</template>
