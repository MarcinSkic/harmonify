<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { Plus } from '@lucide/vue'
import { computed } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useContestsStore } from '@/stores'
import ContestDimensionSection from './ContestDimensionSection.vue'

const props = defineProps<{
  contest: Contest
}>()

const contestsStore = useContestsStore()

const dimensions = computed(() => props.contest.dimensions)
const hasSeveralDimensions = computed(() => dimensions.value.length > 1)

/** "Dimension N" for the next position, skipping any number a renamed dimension already took. */
function nextDimensionName(): string {
  const taken = new Set(dimensions.value.map(d => d.name))
  let n = dimensions.value.length + 1
  while (taken.has(`Dimension ${n}`))
    n++
  return `Dimension ${n}`
}

async function addDimension() {
  try {
    await contestsStore.addDimension(props.contest.id, nextDimensionName())
  }
  catch (err) {
    toast.error(`Failed to add dimension: ${(err as Error).message}`)
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <ContestDimensionSection
      v-for="(dimension, index) in dimensions"
      :key="dimension.id"
      :class="index > 0 ? 'border-t pt-4' : ''"
      :contest="contest"
      :dimension="dimension"
      :show-header="hasSeveralDimensions"
    />

    <Button
      type="button"
      variant="ghost"
      size="sm"
      class="gap-2 self-start"
      @click="addDimension"
    >
      <Plus class="size-3" />
      Add dimension
    </Button>
  </div>
</template>
