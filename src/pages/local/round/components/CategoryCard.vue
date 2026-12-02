<script setup lang="ts">
import type { PickerCategory } from '@/pages/local/stores/localGame'
import { Ban, Star } from '@lucide/vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import CategoryProgressRing from './CategoryProgressRing.vue'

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

function handleKeydown(event: KeyboardEvent) {
  event.preventDefault()
  emit('click')
}
</script>

<template>
  <Card
    class="
      transition outline-none
      focus-visible:ring-2 focus-visible:ring-ring
    "
    :class="[
      disabled
        ? 'pointer-events-none opacity-40'
        : `
          cursor-pointer
          hover:border-primary
        `,
      category.selected && 'border-primary ring-2 ring-primary',
    ]"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-pressed="toggle ? category.selected : undefined"
    :aria-disabled="disabled"
    :title="category.disabledReason === 'limit' ? 'Blocked by the category limit' : undefined"
    :data-testid="`category-${category.id}`"
    @click="emit('click')"
    @keydown.enter="handleKeydown"
    @keydown.space="handleKeydown"
  >
    <CardContent
      class="
        relative flex flex-col items-center gap-3 p-4 text-center
        lg:p-6
      "
    >
      <Ban
        v-if="category.disabledReason === 'limit' && !disabled"
        class="
          absolute top-3 left-3 size-5 text-muted-foreground
          lg:size-6
        "
        data-testid="limit-marker"
      />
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
    </CardContent>
  </Card>
</template>
