<script setup lang="ts">
import type { PickerRandomTile } from '@/pages/local/stores/localGame'
import { Dices } from '@lucide/vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Badge } from '@/components/ui/badge'
import CategoryProgressRing from './CategoryProgressRing.vue'
import PickerTileCard from './PickerTileCard.vue'

/**
 * The "Random" tile of an optional dimension: leaves the dimension to chance — any of its categories
 * — for the dimension's own `skipMultiplier`. Dashed, so it never reads as one more category.
 */
defineProps<{
  tile: PickerRandomTile
  dimensionId: string
  /** As on `CategoryCard`: the round's points with one dimension, the multiplier with several. */
  badge: 'points' | 'multiplier'
  disabled: boolean
  toggle?: boolean
}>()

const emit = defineEmits<{
  click: []
}>()
</script>

<template>
  <PickerTileCard
    class="border-2 border-dashed"
    :selected="tile.selected"
    :disabled-reason="tile.disabledReason"
    :disabled="disabled"
    :toggle="toggle"
    :data-testid="`random-${dimensionId}`"
    @click="emit('click')"
  >
    <Badge
      variant="secondary" class="
        absolute top-3 right-3 px-3 py-1 text-xl
        lg:px-3 lg:py-1 lg:text-2xl
      "
    >
      <PointsDisplay
        v-if="badge === 'points' && tile.points !== undefined"
        :points="tile.points"
        icon-class="size-5 lg:size-6"
      />
      <span v-else>×{{ tile.skipMultiplier }}</span>
    </Badge>
    <CategoryProgressRing
      :current="tile.count"
      :initial="tile.initialCount"
      :unfiltered="tile.narrowed ? tile.unfilteredCount : undefined"
    />
    <span
      class="
        inline-flex items-center gap-2 text-lg font-semibold
        lg:text-2xl
      "
    >
      <Dices
        class="
          size-5
          lg:size-6
        "
      />
      Random
    </span>
  </PickerTileCard>
</template>
