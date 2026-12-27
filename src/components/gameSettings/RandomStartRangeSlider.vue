<script setup lang="ts">
import type { ContestSettings } from '@/db/schemas'
import { ref, watch } from 'vue'
import { Slider } from '@/components/ui/slider'

type Range = ContestSettings['randomStartRange']

const props = defineProps<{
  range: Range
  labelledBy: string
  describedBy?: string
}>()

const emit = defineEmits<{
  change: [range: Range]
}>()

/** Follows the thumb during a drag, while `change` waits for its end. */
const shown = ref<Range>([...props.range])
let reported: Range = [...props.range]

// By value: an equal range in a new array must not interrupt a drag.
watch([
  () => props.range[0],
  () => props.range[1],
], ([from, to]) => {
  shown.value = [from, to]
  reported = [from, to]
})

function report([from, to]: Range) {
  if (from === reported[0] && to === reported[1])
    return
  reported = [from, to]
  emit('change', [from, to])
}
</script>

<template>
  <div class="flex w-full flex-col gap-3 pt-2">
    <!-- The slider does not commit a drag that brings both thumbs together, hence the second event. -->
    <Slider
      role="group"
      :aria-labelledby="labelledBy"
      :aria-describedby="describedBy"
      :min="0"
      :max="100"
      :step="5"
      :model-value="shown"
      @update:model-value="(value) => value && (shown = value as Range)"
      @value-commit="(value) => report(value as Range)"
      @lostpointercapture="report(shown)"
    />
    <span class="text-sm text-muted-foreground">{{ shown[0] }}% – {{ shown[1] }}%</span>
  </div>
</template>
