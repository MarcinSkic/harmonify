<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { ArrowLeft, Copy, Download, Pencil, Trash2 } from '@lucide/vue'
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { useContestsStore } from '@/stores'
import { contestSummary } from '../contestLabels'
import { useContestActions } from '../useContestActions'
import ContestDeleteDialog from './ContestDeleteDialog.vue'
import ContestEditDialog from './ContestEditDialog.vue'

const props = defineProps<{
  contest: Contest
}>()

const emit = defineEmits<{
  delete: []
}>()

const contestsStore = useContestsStore()
const { exportContest, duplicateContest } = useContestActions()

const renameOpen = ref(false)
const deleteOpen = ref(false)

/**
 * A cleared field (`undefined`) is not a value to save — the field is re-keyed back to the stored
 * number instead, since the NumberField keeps showing what was typed otherwise.
 */
const basePointsFieldKey = ref(0)

async function saveBasePoints(value: number | undefined) {
  if (value === props.contest.basePoints)
    return
  if (value === undefined || Number.isNaN(value)) {
    basePointsFieldKey.value++
    return
  }
  try {
    await contestsStore.setBasePoints(props.contest.id, value)
  }
  catch (err) {
    basePointsFieldKey.value++
    toast.error(`Failed to save base points: ${(err as Error).message}`)
  }
}
</script>

<template>
  <header class="flex flex-wrap items-center gap-3 border-b p-4">
    <Button as-child variant="ghost" size="icon">
      <RouterLink :to="{ name: 'contests' }" aria-label="Back to contests">
        <ArrowLeft class="size-5" />
      </RouterLink>
    </Button>

    <div class="min-w-0 flex-[1_1_200px]">
      <div class="flex items-center gap-1">
        <h1 class="text-xl font-bold wrap-anywhere">
          {{ contest.name }}
        </h1>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="h-7 shrink-0"
          aria-label="Rename contest"
          @click="renameOpen = true"
        >
          <Pencil />
        </Button>
      </div>
      <p class="text-sm text-muted-foreground">
        {{ contestSummary(contest) }}
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Label for="contest-base-points" class="text-sm text-muted-foreground">
        Base points
      </Label>
      <NumberField
        id="contest-base-points"
        :key="basePointsFieldKey"
        :model-value="contest.basePoints"
        :min="0.01"
        :step="5"
        :step-snapping="false"
        class="
          w-28
          sm:w-32
        "
        @update:model-value="saveBasePoints"
      >
        <NumberFieldContent>
          <NumberFieldDecrement />
          <NumberFieldInput />
          <NumberFieldIncrement />
        </NumberFieldContent>
      </NumberField>

      <Button
        type="button"
        variant="outline"
        class="max-sm:w-10 max-sm:px-0"
        @click="exportContest(contest)"
      >
        <Download />
        <span
          class="
            sr-only
            sm:not-sr-only
          "
        >Export</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Duplicate contest"
        title="Duplicate contest"
        @click="duplicateContest(contest)"
      >
        <Copy />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Delete contest"
        title="Delete contest"
        @click="deleteOpen = true"
      >
        <Trash2 />
      </Button>
    </div>

    <ContestEditDialog v-model:open="renameOpen" :contest="contest" />
    <ContestDeleteDialog v-model:open="deleteOpen" :contest="contest" @confirm="emit('delete')" />
  </header>
</template>
