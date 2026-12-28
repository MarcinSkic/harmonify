<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { PickerDimension } from '@/pages/local/stores/categoryPicker'
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { fitPickerList, LIST_TILE_GAP } from '../pickerLayout'
import { getDimensionTiles, getPickLabel, hasPick } from '../pickerTiles'
import PickerTileGrid from './PickerTileGrid.vue'

/** One dimension at a time as a list of large tiles, for a phone. A single one has no tabs. */
const props = defineProps<{
  dimensions: PickerDimension[]
}>()

const emit = defineEmits<{
  select: [dimensionId: string, value: string | null]
}>()

/** Dimension on screen; until one is chosen, the first without a pick. */
const activeId = defineModel<string>('activeId')

const activeDimension = computed(() =>
  props.dimensions.find(dimension => dimension.id === activeId.value)
  ?? props.dimensions.find(dimension => !hasPick(dimension))
  ?? props.dimensions[0],
)

const isMulti = computed(() => props.dimensions.length > 1)

const steps = useTemplateRef<ComponentPublicInstance>('steps')
const listArea = useTemplateRef<HTMLElement>('listArea')
const { width, height } = useElementSize(listArea)
const layout = computed(() => fitPickerList(
  getDimensionTiles(activeDimension.value, isMulti.value),
  width.value,
  height.value,
))

const tabColumns = computed(() => props.dimensions.length > 3
  ? 2
  : props.dimensions.length)

function findNextUnpicked(dimensionId: string): PickerDimension | undefined {
  const index = props.dimensions.findIndex(dimension => dimension.id === dimensionId)
  const following = [
    ...props.dimensions.slice(index + 1),
    ...props.dimensions.slice(0, index),
  ]
  return following.find(dimension => !hasPick(dimension))
}

// Moving on unmounts the focused tile, which would send keyboard users back to the page's start.
let shouldFocusNextList = false

/** Focuses the first tile that can be picked, or the tab when there is none. */
function handleListMounted() {
  if (!shouldFocusNextList)
    return
  shouldFocusNextList = false
  const root = steps.value?.$el as HTMLElement | undefined
  const target = root?.querySelector<HTMLElement>(
    '[role="tabpanel"][data-state="active"] [role="button"][aria-disabled="false"]',
  ) ?? root?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
  target?.focus({ preventScroll: true })
}

function handleSelect(dimensionId: string, value: string | null) {
  const next = value === null
    ? undefined
    : findNextUnpicked(dimensionId)
  shouldFocusNextList = next !== undefined
    && listArea.value?.contains(document.activeElement) === true
  activeId.value = next?.id ?? dimensionId
  emit('select', dimensionId, value)
}
</script>

<template>
  <Tabs
    v-if="isMulti"
    ref="steps"
    class="flex flex-col gap-2.5"
    :model-value="activeDimension.id"
    @update:model-value="activeId = String($event)"
  >
    <TabsList
      class="grid gap-2 bg-transparent p-0"
      :style="{ gridTemplateColumns: `repeat(${tabColumns}, minmax(0, 1fr))` }"
    >
      <!-- Fixed height: a pick wrapping to a second line must not resize the list below. -->
      <TabsTrigger
        v-for="dimension in dimensions"
        :key="dimension.id"
        :value="dimension.id"
        class="
          h-18 justify-start rounded-lg border-2 px-1.5 text-left leading-[1.15]
          text-foreground
          data-[state=active]:border-primary data-[state=active]:bg-secondary
        "
        :data-testid="`dimension-tab-${dimension.id}`"
      >
        <span class="block truncate font-bold">{{ dimension.name }}</span>
        <span
          class="line-clamp-2 font-semibold wrap-anywhere whitespace-normal"
          :class="hasPick(dimension) ? 'text-primary' : 'text-muted-foreground'"
        >{{ getPickLabel(dimension) }}</span>
      </TabsTrigger>
    </TabsList>
    <!-- The lists reach into the page padding, so the scrollbar does not cover the tiles. -->
    <div ref="listArea" class="min-h-0 flex-1">
      <!-- A hidden panel unmounts its list, so every step opens scrolled to the top. -->
      <TabsContent
        v-for="dimension in dimensions"
        :key="dimension.id"
        :value="dimension.id"
        class="mt-0 h-full"
        :data-testid="`dimension-${dimension.id}`"
      >
        <ScrollArea class="-mr-3 h-full pr-3">
          <PickerTileGrid
            :dimension="dimension"
            :layout="layout"
            :columns="1"
            :gap="LIST_TILE_GAP"
            is-multi
            @vue:mounted="handleListMounted"
            @select="handleSelect(dimension.id, $event)"
          />
        </ScrollArea>
      </TabsContent>
    </div>
  </Tabs>
  <div v-else ref="listArea">
    <ScrollArea class="-mr-3 h-full pr-3">
      <PickerTileGrid
        :dimension="activeDimension"
        :layout="layout"
        :columns="1"
        :gap="LIST_TILE_GAP"
        :is-multi="false"
        @select="emit('select', activeDimension.id, $event)"
      />
    </ScrollArea>
  </div>
</template>
