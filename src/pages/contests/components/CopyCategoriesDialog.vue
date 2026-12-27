<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import type { CategoryDimension } from '@/engine'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useContestsStore } from '@/stores'
import { countLabel } from '../contestLabels'

const props = defineProps<{
  contest: Contest
  /** The dimension the copies go to. */
  dimension: CategoryDimension
}>()

const open = defineModel<boolean>('open', { required: true })

const contestsStore = useContestsStore()

const sources = computed(() => contestsStore.contests.filter(contest => contest.id !== props.contest.id))
const sourceId = ref('')
const source = computed(() => sources.value.find(contest => contest.id === sourceId.value))

const selectedIds = ref(new Set<string>())

watch(open, (isOpen) => {
  if (isOpen)
    selectSource(sources.value[0]?.id ?? '')
}, { immediate: true })

function selectSource(id: string) {
  sourceId.value = id
  selectedIds.value = new Set()
}

const takenNames = computed(() => new Set(
  props.contest.dimensions.flatMap(d => d.categories.map(c => c.displayName)),
))

/** The dimensions of the source that have something to show; each with what can be copied from it. */
const groups = computed(() => (source.value?.dimensions ?? [])
  .filter(({ categories }) => categories.length > 0)
  .map(({ id, name, categories }) => {
    const rows = categories.map(category => ({
      category,
      isTaken: takenNames.value.has(category.displayName),
    }))
    const availableIds = rows.filter(row => !row.isTaken).map(row => row.category.id)
    return {
      id,
      name,
      rows,
      availableIds,
      isAllSelected: availableIds.every(categoryId => selectedIds.value.has(categoryId)),
    }
  }))

/** Only what is still on offer: either contest may change in another tab while the dialog is open. */
const copiedIds = computed(() => groups.value
  .flatMap(group => group.availableIds)
  .filter(id => selectedIds.value.has(id)))

function setSelected(categoryIds: string[], isSelected: boolean) {
  const next = new Set(selectedIds.value)
  for (const id of categoryIds) {
    if (isSelected)
      next.add(id)
    else
      next.delete(id)
  }
  selectedIds.value = next
}

const isCopying = ref(false)

async function handleSubmit() {
  isCopying.value = true
  try {
    await contestsStore.copyCategories(props.contest.id, props.dimension.id, sourceId.value, copiedIds.value)
    open.value = false
  }
  catch (err) {
    toast.error(`Failed to copy categories: ${(err as Error).message}`)
  }
  finally {
    isCopying.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90dvh] max-w-lg flex-col">
      <DialogHeader>
        <DialogTitle class="wrap-anywhere">
          {{ contest.dimensions.length > 1 ? `Copy to ${dimension.name}` : 'Copy categories' }}
        </DialogTitle>
        <DialogDescription>
          Copies are independent: later changes stay in this contest.
        </DialogDescription>
      </DialogHeader>

      <div class="grid gap-2">
        <Label for="copy-source">From contest</Label>
        <Select :model-value="sourceId" @update:model-value="value => selectSource(value as string)">
          <SelectTrigger id="copy-source">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="{ id, name } in sources" :key="id" :value="id">
              {{ name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="
        flex min-h-0 flex-col gap-3.5 overflow-y-auto rounded-md border p-3
      "
      >
        <p v-if="groups.length === 0" class="
          py-3 text-center text-sm text-muted-foreground
        "
        >
          No categories in this contest.
        </p>
        <div
          v-for="group in groups"
          :key="group.id"
          role="group"
          :aria-label="group.name"
        >
          <div class="flex items-center justify-between gap-2">
            <h3
              v-if="source && source.dimensions.length > 1"
              class="
                min-w-0 text-sm font-semibold wrap-anywhere
                text-muted-foreground
              "
            >
              {{ group.name }}
            </h3>
            <Button
              v-if="group.availableIds.length > 0"
              type="button"
              variant="ghost"
              size="sm"
              class="ml-auto shrink-0"
              @click="setSelected(group.availableIds, !group.isAllSelected)"
            >
              {{ group.isAllSelected ? 'Clear' : 'Select all' }}
            </Button>
          </div>
          <label
            v-for="{ category, isTaken } in group.rows"
            :key="category.id"
            class="flex min-h-10 items-center gap-2.5 text-sm"
            :class="isTaken ? 'text-muted-foreground' : 'cursor-pointer'"
          >
            <Checkbox
              :model-value="selectedIds.has(category.id) && !isTaken"
              :disabled="isTaken"
              @update:model-value="value => setSelected([category.id], value === true)"
            />
            <span class="min-w-0 flex-1 wrap-anywhere">{{ category.displayName }}</span>
            <span class="shrink-0 text-xs text-muted-foreground">
              {{ isTaken ? 'Already in this contest' : `×${category.multiplier}` }}
            </span>
          </label>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          Cancel
        </Button>
        <Button type="button" :disabled="copiedIds.length === 0 || isCopying" @click="handleSubmit">
          Copy {{ countLabel(copiedIds.length, 'category', 'categories') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
