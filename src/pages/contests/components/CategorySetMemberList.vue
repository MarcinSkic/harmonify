<script setup lang="ts">
import type { CategorySet } from '@/db/schemas'
import { Plus } from '@lucide/vue'
import { computed } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useCategorySetsStore } from '@/stores'
import CategorySetDimensionSection from './CategorySetDimensionSection.vue'

const props = defineProps<{
  categorySet: CategorySet
}>()

const categorySetsStore = useCategorySetsStore()

const dimensions = computed(() => props.categorySet.dimensions)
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
    await categorySetsStore.addDimension(props.categorySet.id, nextDimensionName())
  }
  catch (err) {
    toast.error(`Failed to add dimension: ${(err as Error).message}`)
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <CategorySetDimensionSection
      v-for="(dimension, index) in dimensions"
      :key="dimension.id"
      :class="index > 0 ? 'border-t pt-4' : ''"
      :category-set="categorySet"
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
