<script setup lang="ts">
import type { PickerCategory } from '@/pages/local/stores/localGame'
import { Star } from '@lucide/vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Badge } from '@/components/ui/badge'
import CategoryProgressRing from './CategoryProgressRing.vue'
import PickerTileCard from './PickerTileCard.vue'

defineProps<{
  category: PickerCategory
  /**
   * `points` — what the round is worth (one dimension: the card is the whole pick); `multiplier` —
   * the category's share of it (several dimensions: points only exist once every one is picked).
   */
  badge: 'points' | 'multiplier'
  disabled: boolean
  /** The card toggles a pick (several dimensions) rather than playing at once. */
  toggle?: boolean
}>()

const emit = defineEmits<{
  click: []
}>()
</script>

<template>
  <PickerTileCard
    :selected="category.selected"
    :disabled-reason="category.disabledReason"
    :disabled="disabled"
    :toggle="toggle"
    :data-testid="`category-${category.id}`"
    @click="emit('click')"
  >
    <Badge
      variant="secondary" class="
        absolute top-3 right-3 px-3 py-1 text-xl
        lg:px-3 lg:py-1 lg:text-2xl
      "
    >
      <PointsDisplay
        v-if="badge === 'points' && category.points !== undefined"
        :points="category.points"
        icon-class="size-5 lg:size-6"
      />
      <span v-else class="inline-flex items-center gap-1">
        ×{{ category.multiplier }}
        <Star
          v-if="badge === 'multiplier'"
          class="
            size-5
            lg:size-6
          "
        />
      </span>
    </Badge>
    <CategoryProgressRing
      :current="category.count"
      :initial="category.initialCount"
      :unfiltered="category.narrowed ? category.unfilteredCount : undefined"
    />
    <span
      class="
        text-lg font-semibold
        lg:text-2xl
      "
    >{{ category.displayName }}</span>
    <span
      v-if="category.description"
      class="
        text-xs text-muted-foreground
        lg:text-sm
      "
    >
      {{ category.description }}
    </span>
  </PickerTileCard>
</template>
