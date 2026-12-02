<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  current: number
  initial: number
  /**
   * Tracks left before the other dimensions' picks narrowed `current`. When set, it is drawn as a
   * muted arc behind the coloured one and shown as a small number under the main count.
   */
  unfiltered?: number
}>()

function remainingStart(count: number): string {
  if (props.initial === 0)
    return '100%'
  return `${Math.round((1 - count / props.initial) * 100)}%`
}

const fillPercentage = computed(() => remainingStart(props.current))

// Without a narrowing the muted arc starts where the coloured one does, so it never shows.
const unfilteredPercentage = computed(() => remainingStart(props.unfiltered ?? props.current))

const ringColor = computed(() => {
  if (props.initial === 0)
    return 'hsl(0, 70%, 50%)'
  const ratio = props.current / props.initial
  if (ratio > 0.5)
    return 'hsl(142, 70%, 45%)'
  if (ratio > 0.2)
    return 'hsl(45, 90%, 50%)'
  return 'hsl(0, 70%, 50%)'
})
</script>

<template>
  <div
    class="
      ring-bg flex size-16 flex-col items-center justify-center rounded-full
      border-[6px] border-transparent text-2xl leading-none font-bold
      lg:size-24 lg:border-8 lg:text-4xl
    "
    data-testid="category-ring"
  >
    <span data-testid="ring-count">{{ current }}</span>
    <span
      v-if="unfiltered !== undefined"
      class="
        text-xs font-medium text-muted-foreground
        lg:text-base
      "
      data-testid="ring-unfiltered"
    >{{ unfiltered }}</span>
  </div>
</template>

<style scoped>
.ring-bg {
  background:
    var(--gradient-background, hsl(var(--background))) fixed content-box no-repeat,
    conic-gradient(
        transparent v-bind(unfilteredPercentage),
        hsl(var(--muted-foreground) / 0.35) 0 v-bind(fillPercentage),
        v-bind(ringColor) 0
      )
      border-box;
}
</style>
