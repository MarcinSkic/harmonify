<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { Copy, Download, EllipsisVertical, Pencil, Trash2 } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { contestRules, contestSummary } from '../contestLabels'
import { useContestActions } from '../useContestActions'

const props = defineProps<{
  contest: Contest
}>()

const emit = defineEmits<{
  rename: []
  delete: []
}>()

/** More names than fit one line of a card, so that the line is cut by its width. */
const PREVIEWED_CATEGORIES = 6

const { exportContest, duplicateContest } = useContestActions()

/** The name of an only dimension says nothing, so its first categories stand in for it. */
const rows = computed(() => {
  const { dimensions } = props.contest
  if (dimensions.length > 1)
    return dimensions.map(({ id, name, categories }) => ({ id, label: name, count: categories.length }))

  return dimensions
    .filter(({ categories }) => categories.length > 0)
    .map(({ id, categories }) => {
      const names = categories.slice(0, PREVIEWED_CATEGORIES).map(c => c.displayName).join(', ')
      return {
        id,
        label: categories.length > PREVIEWED_CATEGORIES
          ? `${names}…`
          : names,
        count: categories.length,
      }
    })
})
</script>

<template>
  <article
    class="
      relative flex rounded-lg border bg-card text-card-foreground
      transition-colors
      hover:border-muted-foreground
    "
  >
    <RouterLink
      :to="{ name: 'contest', params: { id: contest.id } }"
      class="
        flex min-w-0 flex-1 flex-col gap-3.5 rounded-lg p-4
        focus-visible:ring-2 focus-visible:ring-ring
        focus-visible:outline-hidden
      "
    >
      <div class="pr-9">
        <h2 class="text-lg/6 font-semibold wrap-anywhere">
          {{ contest.name }}
        </h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          {{ contestSummary(contest) }}
        </p>
      </div>
      <div class="flex flex-col gap-1.5 text-sm">
        <div v-for="row in rows" :key="row.id" class="
          flex justify-between gap-3
        "
        >
          <span class="truncate">{{ row.label }}</span>
          <span class="text-muted-foreground">{{ row.count }}</span>
        </div>
      </div>
      <p class="mt-auto border-t pt-3 text-sm text-muted-foreground">
        {{ contestRules(contest) }}
      </p>
    </RouterLink>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="absolute top-2 right-1.5"
          :aria-label="`Actions for ${contest.name}`"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem @select="emit('rename')">
          <Pencil /> Rename
        </DropdownMenuItem>
        <DropdownMenuItem @select="duplicateContest(contest)">
          <Copy /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem @select="exportContest(contest)">
          <Download /> Export
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" @select="emit('delete')">
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </article>
</template>
