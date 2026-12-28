<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import type { FieldLimitation, MultiValueMode } from '@/engine'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import SuggestInput from '@/components/SuggestInput.vue'
import { Button } from '@/components/ui/button'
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
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useNavidromeTagIndex } from '@/composables/useNavidromeTagIndex'
import { fieldLimitationSchema } from '@/engine'
import { findDuplicatePairLimitationName } from '@/lib/contestJson'
import { useContestsStore, useOverlayFieldsStore } from '@/stores'
import PairLimitRows from './PairLimitRows.vue'
import { formFromLimitation, limitationFromForm } from './valueLimitationForm'

const props = defineProps<{
  contest: Contest
  limitation: FieldLimitation | null
}>()

const open = defineModel<boolean>('open', { required: true })

const contestsStore = useContestsStore()
const overlayFieldsStore = useOverlayFieldsStore()
const { tagNames, load: loadTagIndex } = useNavidromeTagIndex()

loadTagIndex()

const fieldSuggestions = computed(() => {
  const names = new Set([
    ...tagNames.value,
    ...overlayFieldsStore.overlayFields.map(field => field.name),
  ])
  return [...names].sort((a, b) => a.localeCompare(b))
})

const isEditMode = computed(() => props.limitation !== null)

/**
 * `null` while adding a new entry. While editing, this is the entry's `name` at the moment the
 * dialog was opened — used to find its position on save (even if the user renames it in the form)
 * and to exclude it from the duplicate-name check against itself.
 */
const originalName = ref<string | null>(null)

const form = ref(formFromLimitation(null))

watch(
  () => [open.value, props.limitation] as const,
  ([isOpen, limitation]) => {
    if (!isOpen)
      return

    originalName.value = limitation?.name ?? null

    form.value = formFromLimitation(limitation)
  },
  { immediate: true },
)

async function handleSubmit() {
  const payload = limitationFromForm(form.value)

  const siblings = props.contest.valueLimitations
    .filter(l => l.name !== originalName.value)
  if (siblings.some(l => l.name === payload.name)) {
    toast.error(`A value limitation named "${payload.name}" already exists in this contest`)
    return
  }

  // Two pair limits naming the same field would resolve to the same (X, Y) counter and double-charge
  // it — the engine assumes this can't happen (see the comment in `valuesLimitations.ts`).
  const duplicatePairName = findDuplicatePairLimitationName(payload.otherValuesLimit ?? [])
  if (duplicatePairName) {
    toast.error(`A pair limit named "${duplicatePairName}" is already used in this entry`)
    return
  }

  const validation = fieldLimitationSchema.safeParse(payload)
  if (!validation.success) {
    toast.error(validation.error.issues[0]?.message ?? 'Invalid value limitation')
    return
  }

  const current = props.contest.valueLimitations
  const existingIndex = current.findIndex(l => l.name === originalName.value)
  const next = existingIndex >= 0
    ? current.map((l, i) => (i === existingIndex
        ? validation.data
        : l))
    : [...current, validation.data]

  try {
    await contestsStore.setValueLimitations(props.contest.id, next)
    open.value = false
  }
  catch (err) {
    toast.error(`Failed to save value limitation: ${(err as Error).message}`)
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-lg">
      <DialogHeader>
        <DialogTitle>{{ isEditMode ? 'Edit value limit' : 'Add value limit' }}</DialogTitle>
        <DialogDescription>
          Caps how many times the same field value repeats in the pool.
        </DialogDescription>
      </DialogHeader>

      <form class="grid gap-4 py-2" @submit.prevent="handleSubmit">
        <div class="grid gap-2">
          <Label for="limitation-name">Field</Label>
          <SuggestInput
            id="limitation-name"
            v-model="form.name"
            :suggestions="fieldSuggestions"
            placeholder="e.g. work"
          />
        </div>

        <div class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3">
          <Label for="limitation-self-limit">Self max</Label>
          <NumberField
            id="limitation-self-limit"
            :model-value="form.selfLimit ?? undefined"
            :min="0"
            class="w-40"
            @update:model-value="(v) => (form.selfLimit = typeof v === 'number' && !Number.isNaN(v) ? v : null)"
          >
            <NumberFieldContent>
              <NumberFieldDecrement />
              <NumberFieldInput placeholder="No limit" />
              <NumberFieldIncrement />
            </NumberFieldContent>
          </NumberField>
        </div>

        <div class="grid gap-2">
          <Label>Multi-value</Label>
          <ToggleGroup
            type="single"
            class="w-full"
            :model-value="form.multiValue"
            @update:model-value="(v) => v && (form.multiValue = v as MultiValueMode)"
          >
            <ToggleGroupItem
              value="all"
              class="
                flex-1
                data-[state=on]:bg-primary
                data-[state=on]:text-primary-foreground
              "
            >
              all
            </ToggleGroupItem>
            <ToggleGroupItem
              value="first"
              class="
                flex-1
                data-[state=on]:bg-primary
                data-[state=on]:text-primary-foreground
              "
            >
              first
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div class="grid gap-2">
          <Label>Pair limits</Label>
          <PairLimitRows v-model="form.pairs" :field-suggestions="fieldSuggestions" />
        </div>
      </form>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          Cancel
        </Button>
        <Button type="button" @click="handleSubmit">
          {{ isEditMode ? 'Save' : 'Add' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
