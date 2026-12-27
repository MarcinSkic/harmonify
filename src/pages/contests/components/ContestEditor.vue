<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { Plus } from '@lucide/vue'
import { computed, useTemplateRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useContestsStore } from '@/stores'
import { focusMenuOf, focusTile } from '../menuFocus'
import ContestDimensionSection from './ContestDimensionSection.vue'
import ContestGameSettings from './ContestGameSettings.vue'
import ContestHeader from './ContestHeader.vue'
import ContestRules from './ContestRules.vue'
import { useCategoryDrag } from './useCategoryDrag'

const props = defineProps<{
  contest: Contest
}>()

const emit = defineEmits<{
  delete: []
}>()

const contestsStore = useContestsStore()

const dimensions = computed(() => props.contest.dimensions)

async function moveCategory(categoryId: string, dimensionId: string, index: number): Promise<boolean> {
  try {
    await contestsStore.moveCategory(props.contest.id, categoryId, dimensionId, index)
    return true
  }
  catch (err) {
    toast.error(`Failed to move category: ${(err as Error).message}`)
    return false
  }
}

const main = useTemplateRef('main')
/** Focuses a moved category once its tile shows up in the new place. */
let focusMoved: (() => void) | null = null

async function moveFromMenu(categoryId: string, dimensionId: string, index: number) {
  focusMoved = () => focusMenuOf(main.value, 'data-category-id', categoryId)
  if (!await moveCategory(categoryId, dimensionId, index))
    focusMoved = null
}

function handleMovedInDialog(categoryId: string, dimensionId: string) {
  const focus = () => focusTile(main.value, categoryId)
  const isShown = dimensions.value
    .find(d => d.id === dimensionId)
    ?.categories
    .some(c => c.id === categoryId)
  if (isShown)
    focus()
  else
    focusMoved = focus
}

// The focus is lost with the tile of the old place, so it follows the category to the new one.
watch(dimensions, () => {
  focusMoved?.()
  focusMoved = null
}, { flush: 'post' })

const drag = useCategoryDrag(() => dimensions.value, moveCategory)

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
  <ContestHeader :contest="contest" @delete="emit('delete')" />

  <main ref="main" class="min-h-0 flex-1 overflow-auto px-4 pt-6 pb-12">
    <div class="mx-auto flex max-w-350 flex-col gap-8">
      <ContestDimensionSection
        v-for="dimension in dimensions"
        :key="dimension.id"
        :contest="contest"
        :dimension="dimension"
        :drag="drag"
        @move="moveFromMenu"
        @moved="handleMovedInDialog"
      />

      <Button
        type="button"
        variant="outline"
        class="self-start"
        @click="addDimension"
      >
        <Plus />
        Add dimension
      </Button>

      <ContestGameSettings :contest="contest" />

      <ContestRules :contest="contest" />
    </div>
  </main>
</template>
