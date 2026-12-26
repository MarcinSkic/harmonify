<script setup lang="ts">
import type { DimensionWithMembers } from '@/stores'
import { Plus } from '@lucide/vue'
import { computed } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useCategorySetsStore } from '@/stores'
import CategorySetDimensionSection from './CategorySetDimensionSection.vue'

const props = defineProps<{
  setId: string
  dimensions: DimensionWithMembers[]
}>()

const categorySetsStore = useCategorySetsStore()

const setMembers = computed(() => props.dimensions.flatMap(d => d.members))
const hasSeveralDimensions = computed(() => props.dimensions.length > 1)

/** "Dimension N" for the next position, skipping any number a renamed dimension already took. */
function nextDimensionName(): string {
  const taken = new Set(props.dimensions.map(d => d.dimension.name))
  let n = props.dimensions.length + 1
  while (taken.has(`Dimension ${n}`))
    n++
  return `Dimension ${n}`
}

async function addDimension() {
  try {
    await categorySetsStore.addDimension(props.setId, nextDimensionName())
  }
  catch (err) {
    toast.error(`Failed to add dimension: ${(err as Error).message}`)
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <CategorySetDimensionSection
      v-for="({ dimension, members }, index) in dimensions"
      :key="dimension.id"
      :class="index > 0 ? 'border-t pt-4' : ''"
      :set-id="setId"
      :dimension="dimension"
      :members="members"
      :set-members="setMembers"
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
