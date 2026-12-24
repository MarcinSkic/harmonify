<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { PickerDimension } from '@/pages/local/stores/localGame'
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { ScrollArea } from '@/components/ui/scroll-area'
import { COLUMNS_TILE_GAP, computeGroupGap, fitPickerColumns } from '../pickerLayout'
import { getDimensionTiles, getPickLabel, hasPick } from '../pickerTiles'
import PickerTileGrid from './PickerTileGrid.vue'

/** All dimensions side by side, sized so that none has to scroll. A single one has no heading. */
const props = defineProps<{
  dimensions: PickerDimension[]
}>()

const emit = defineEmits<{
  select: [dimensionId: string, value: string | null]
}>()

const isMulti = computed(() => props.dimensions.length > 1)

const { width } = useElementSize(useTemplateRef<HTMLElement>('groups'))
// Headings never wrap, so the tile areas are equally high and any of them can be measured.
const tileAreas = useTemplateRef<ComponentPublicInstance[]>('tileAreas')
const { height } = useElementSize(computed(() => tileAreas.value?.[0]))

const groupGap = computed(() => computeGroupGap(width.value))
const layout = computed(() => fitPickerColumns(
  props.dimensions.map(dimension => getDimensionTiles(dimension, isMulti.value)),
  width.value,
  height.value,
  groupGap.value,
))

/** Basis covers the gaps between a group's own columns, which leaves every tile equally wide. */
function getGroupFlex(columns: number): string {
  return `${columns} 1 ${(columns - 1) * COLUMNS_TILE_GAP}px`
}
</script>

<template>
  <div
    ref="groups"
    class="flex"
    :style="{ gap: `${groupGap}px` }"
  >
    <section
      v-for="(dimension, index) in dimensions"
      :key="dimension.id"
      class="flex min-h-0 min-w-0 flex-col gap-3.5"
      :style="{ flex: getGroupFlex(layout.columns[index]) }"
      :data-testid="`dimension-${dimension.id}`"
    >
      <div
        v-if="isMulti"
        class="
          border-b-2 pb-2 text-[clamp(24px,min(2.08vw,3.57vh),46px)]
          leading-[1.3]
        "
      >
        <h3 class="truncate font-bold" :title="dimension.name">
          {{ dimension.name }}
        </h3>
        <p
          class="truncate text-[0.9em] font-semibold"
          :class="hasPick(dimension) ? 'text-primary' : 'text-muted-foreground'"
          :title="getPickLabel(dimension)"
        >
          {{ getPickLabel(dimension) }}
        </p>
      </div>
      <!-- Reaches into the gap beside the group, so the scrollbar does not cover the tiles. -->
      <ScrollArea ref="tileAreas" class="-mr-3 min-h-0 flex-1 pr-3">
        <PickerTileGrid
          :dimension="dimension"
          :layout="layout"
          :columns="layout.columns[index]"
          :gap="COLUMNS_TILE_GAP"
          :is-multi="isMulti"
          @select="emit('select', dimension.id, $event)"
        />
      </ScrollArea>
    </section>
  </div>
</template>
