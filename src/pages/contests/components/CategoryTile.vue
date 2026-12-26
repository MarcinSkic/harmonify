<script setup lang="ts">
import type { Category } from '@/db/schemas'
import { EllipsisVertical } from '@lucide/vue'
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { describeMatch } from './describeMatch'

export interface CategoryMove {
  label: string
  dimensionId: string
  /** As `ContestService.moveCategory` counts it: once the category has left its old place. */
  index: number
}

const props = defineProps<{
  category: Category
  moves: CategoryMove[]
  /** The side a dragged category would land on. */
  marker: 'before' | 'after' | null
}>()

const emit = defineEmits<{
  edit: []
  delete: []
  move: [move: CategoryMove]
}>()

const conditions = computed(() => describeMatch(props.category.match))
</script>

<template>
  <div
    class="
      relative flex min-h-24 rounded-lg border bg-card text-card-foreground
      transition-colors
      hover:border-muted-foreground
    "
  >
    <!-- In the middle of the gap between two tiles. -->
    <div
      v-if="marker"
      data-testid="drop-marker"
      class="pointer-events-none absolute inset-y-0 w-1 rounded-full bg-primary"
      :class="marker === 'before' ? '-left-2.25' : '-right-2.25'"
    />

    <button
      type="button"
      class="
        flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1 rounded-lg
        p-3 text-left
        focus-visible:ring-2 focus-visible:ring-ring
        focus-visible:outline-hidden
      "
      @click="emit('edit')"
    >
      <span class="pr-7.5 text-sm/5 font-semibold wrap-anywhere">
        {{ category.displayName }}
      </span>
      <span
        class="line-clamp-2 text-xs/4.5 wrap-anywhere text-muted-foreground"
        :title="conditions"
      >
        {{ conditions }}
      </span>
      <span
        class="mt-auto text-sm font-semibold"
        :class="category.multiplier === 1 ? 'text-muted-foreground' : `
          text-amber-400
        `"
      >
        ×{{ category.multiplier }}
      </span>
    </button>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="absolute top-0.5 right-0.5"
          :aria-label="`Actions for ${category.displayName}`"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          v-for="move in moves"
          :key="move.label"
          @select="emit('move', move)"
        >
          {{ move.label }}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" @select="emit('delete')">
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
