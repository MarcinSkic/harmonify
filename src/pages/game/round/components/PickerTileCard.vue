<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import type { PickerLayout, PickerTile } from '../pickerLayout'
import type { PickerTileState } from '../pickerTiles'
import { Ban, Dices, Star } from '@lucide/vue'
import { computed } from 'vue'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { countDescriptionLines } from '../pickerLayout'
import CategoryProgressRing from './CategoryProgressRing.vue'

/**
 * The clickable tile shared by a category and the "Random" of the picker. Its `em` paddings and
 * gaps are what `pickerLayout.ts` measures with — change them together.
 */
const props = defineProps<{
  tile: PickerTile
  state: PickerTileState
  layout: PickerLayout
  disabled: boolean
  /** The tile toggles a pick (several dimensions) rather than playing at once. */
  toggle?: boolean
  class?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  click: []
}>()

const isLimited = computed(() => props.state.disabledReason === 'limit')

const title = computed(() => {
  const lines = [
    isLimited.value
      ? 'Blocked by the category limit'
      : '',
    props.tile.description,
  ].filter(Boolean)
  return lines.length > 0
    ? lines.join('\n')
    : undefined
})

const descriptionLines = computed(() => countDescriptionLines(props.tile, props.layout))

function handleKeydown(event: KeyboardEvent) {
  event.preventDefault()
  emit('click')
}
</script>

<template>
  <Card
    :class="cn(
      `
        flex min-w-0 items-center gap-[0.5em] overflow-hidden border-2
        px-[0.5em] py-1 text-left leading-[1.15] transition outline-none
        select-none
        focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
      `,
      disabled
        ? 'pointer-events-none opacity-40'
        : 'cursor-pointer',
      !disabled && !isLimited && 'hover:border-primary',
      // A limit-blocked tile is red whether or not it can still be clicked: in several dimensions a
      // pick elsewhere may lift the block, so it stays selectable there.
      isLimited && 'border-destructive bg-destructive/10',
      state.selected && 'bg-primary text-primary-foreground',
      state.selected && (isLimited
        ? 'ring-2 ring-destructive ring-inset'
        : 'border-primary'),
      props.class,
    )"
    :style="{ fontSize: `${layout.nameFontSize}px` }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-pressed="toggle ? state.selected : undefined"
    :aria-disabled="disabled"
    :title="title"
    @click="emit('click')"
    @keydown.enter="handleKeydown"
    @keydown.space="handleKeydown"
  >
    <div class="relative shrink-0">
      <CategoryProgressRing
        :current="state.count"
        :initial="state.initialCount"
        :unfiltered="state.unfilteredCount"
        :size="layout.ringSize"
        :text-size="layout.ringTextSize"
      />
      <Ban
        v-if="isLimited"
        class="
          absolute right-0 bottom-0 size-[0.8em] rounded-full
          bg-destructive-foreground text-destructive
        "
        data-testid="limit-marker"
      />
    </div>
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <div class="flex items-center gap-[0.3em] font-semibold">
        <Dices v-if="tile.isRandom" class="size-[1.1em] shrink-0" />
        <!-- The padding makes room for descenders, which the clamp's overflow would cut. -->
        <span class="
          my-[-0.1em] line-clamp-3 min-w-0 flex-1 py-[0.1em] wrap-anywhere
        "
        >{{ tile.name }}</span>
        <Badge
          variant="secondary"
          class="
            shrink-0 gap-[0.2em] border-0 px-[0.5625em] py-[0.1875em]
            text-[0.8em] leading-[1.3]
          "
        >
          {{ tile.badge }}
          <Star class="size-[1em]" />
        </Badge>
      </div>
      <span
        v-if="tile.description"
        :class="cn(
          'line-clamp-(--description-lines) pb-px leading-[1.3] wrap-anywhere',
          state.selected ? 'text-primary-foreground/80' : `
            text-muted-foreground
          `,
        )"
        :style="{
          '--description-lines': descriptionLines,
          'fontSize': `${layout.descriptionFontSize}px`,
        }"
      >{{ tile.description }}</span>
    </div>
  </Card>
</template>
