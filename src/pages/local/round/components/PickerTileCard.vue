<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import type { PickBlockReason } from '@/pages/local/stores/localGame'
import { Ban } from '@lucide/vue'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/**
 * The clickable shell shared by a category tile and the "Random" tile of the picker: selection,
 * keyboard handling and the look of a blocked tile. What the tile says goes in the slot.
 */
const props = defineProps<{
  selected: boolean
  disabledReason: PickBlockReason | null
  disabled: boolean
  /** The tile toggles a pick (several dimensions) rather than playing at once. */
  toggle?: boolean
  class?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  click: []
}>()

function handleKeydown(event: KeyboardEvent) {
  event.preventDefault()
  emit('click')
}
</script>

<template>
  <Card
    :class="cn(
      `
        transition outline-none
        focus-visible:ring-2 focus-visible:ring-ring
      `,
      disabled
        ? 'pointer-events-none opacity-40'
        : `
          cursor-pointer
          hover:border-primary
        `,
      // A limit-blocked tile is red whether or not it can still be clicked: in several dimensions a
      // pick elsewhere may lift the block, so it stays selectable there.
      disabledReason === 'limit' && 'border-destructive bg-destructive/10',
      selected && 'border-primary ring-2 ring-primary',
      props.class,
    )"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-pressed="toggle ? selected : undefined"
    :aria-disabled="disabled"
    :title="disabledReason === 'limit' ? 'Blocked by the category limit' : undefined"
    @click="emit('click')"
    @keydown.enter="handleKeydown"
    @keydown.space="handleKeydown"
  >
    <CardContent
      class="
        relative flex flex-col items-center gap-3 p-4 text-center
        lg:p-6
      "
    >
      <Ban
        v-if="disabledReason === 'limit'"
        class="
          absolute top-3 left-3 size-5 text-destructive
          lg:size-6
        "
        data-testid="limit-marker"
      />
      <slot />
    </CardContent>
  </Card>
</template>
