<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  current: number
  initial: number
  /** Tracks left before the other dimensions' picks narrowed `current`, drawn as a muted arc. */
  unfiltered: number
  /** Diameter and font size of the count, in px. */
  size: number
  textSize: number
}>()

// The font size suits three digits; a category of a big library may have more.
const FITTING_DIGITS = 3

const countFontSize = computed(() => {
  const digits = String(props.current).length
  return props.textSize * Math.min(1, FITTING_DIGITS / digits)
})

function remainingStart(count: number): string {
  if (props.initial === 0)
    return '100%'
  return `${Math.round((1 - count / props.initial) * 100)}%`
}

const fillPercentage = computed(() => remainingStart(props.current))

const unfilteredPercentage = computed(() => remainingStart(props.unfiltered))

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
    class="ring-bg grid shrink-0 place-items-center rounded-full"
    :style="{ width: `${size}px`, height: `${size}px` }"
    data-testid="category-ring"
  >
    <span
      class="
        grid size-4/5 place-items-center rounded-full bg-background leading-none
        font-bold text-foreground tabular-nums
      "
      :style="{ fontSize: `${countFontSize}px` }"
      data-testid="ring-count"
    >{{ current }}</span>
  </div>
</template>

<style scoped>
/* Opaque underneath, so the arcs read the same on a selected tile filled with the primary colour. */
.ring-bg {
  background:
    conic-gradient(
      hsl(var(--muted-foreground) / 0.12) v-bind(unfilteredPercentage),
      hsl(var(--muted-foreground) / 0.45) 0 v-bind(fillPercentage),
      v-bind(ringColor) 0
    ),
    hsl(var(--background));
}
</style>
