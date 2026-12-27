<script setup lang="ts">
import type { CategoryDimension } from '@/db/schemas'
import { Copy, Pencil, Trash2 } from '@lucide/vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { toast } from 'vue-sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { Switch } from '@/components/ui/switch'
import { useContestsStore } from '@/stores'
import { countLabel } from '../contestLabels'

const props = defineProps<{
  contestId: string
  dimension: CategoryDimension
  /**
   * `true` for the only dimension of a contest: it can be neither renamed meaningfully (the picker
   * shows no dimension names then) nor removed, so its name and remove button are left out.
   * The Optional row stays — a one-dimension contest may still be played blind.
   */
  isOnly: boolean
}>()

const emit = defineEmits<{
  copy: []
}>()

const contestsStore = useContestsStore()

const copyBlockReason = computed(() => contestsStore.contests.some(contest => contest.id !== props.contestId)
  ? undefined
  : 'There is no other contest to copy from')

const isRenaming = ref(false)
const draftName = ref('')
const nameInput = useTemplateRef<{ $el: HTMLInputElement }>('nameInput')
const renameButton = useTemplateRef<{ $el: HTMLButtonElement }>('renameButton')

async function startRename() {
  draftName.value = props.dimension.name
  isRenaming.value = true
  await nextTick()
  nameInput.value?.$el.select()
}

/** From the keyboard only: the focus would otherwise be lost with the input. */
async function returnFocus() {
  await nextTick()
  renameButton.value?.$el.focus()
}

async function commitName() {
  // Taking the input away blurs it too, after the name was already saved or given up.
  if (!isRenaming.value)
    return
  isRenaming.value = false

  const name = draftName.value.trim()
  if (name === props.dimension.name)
    return
  try {
    await contestsStore.updateDimension(props.contestId, props.dimension.id, { name })
  }
  catch (err) {
    toast.error(`Failed to rename dimension: ${(err as Error).message}`)
  }
}

function cancelRename() {
  isRenaming.value = false
  returnFocus()
}

async function setOptional(optional: boolean) {
  try {
    await contestsStore.updateDimension(props.contestId, props.dimension.id, { optional })
  }
  catch (err) {
    toast.error(`Failed to update dimension: ${(err as Error).message}`)
  }
}

/**
 * A cleared field (`undefined`) is not a value to save — the field is re-keyed back to the stored
 * number instead, since the NumberField keeps showing what was typed otherwise.
 */
const skipMultiplierFieldKey = ref(0)

async function saveSkipMultiplier(value: number | undefined) {
  if (value === props.dimension.skipMultiplier)
    return
  if (value === undefined || Number.isNaN(value)) {
    skipMultiplierFieldKey.value++
    return
  }
  try {
    await contestsStore.updateDimension(props.contestId, props.dimension.id, { skipMultiplier: value })
  }
  catch (err) {
    skipMultiplierFieldKey.value++
    toast.error(`Failed to save random multiplier: ${(err as Error).message}`)
  }
}

const confirmRemoveOpen = ref(false)

async function removeDimension() {
  try {
    await contestsStore.removeDimension(props.contestId, props.dimension.id)
  }
  catch (err) {
    toast.error(`Failed to remove dimension: ${(err as Error).message}`)
  }
}

/** An empty dimension goes straight away; one holding categories asks first. */
function requestRemove() {
  if (props.dimension.categories.length === 0)
    removeDimension()
  else
    confirmRemoveOpen.value = true
}
</script>

<template>
  <div class="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
    <div v-if="!isOnly" class="flex min-w-0 flex-[1_1_220px] items-center gap-1">
      <Input
        v-if="isRenaming"
        ref="nameInput"
        v-model="draftName"
        aria-label="Dimension name"
        class="max-w-80 text-lg font-semibold"
        @blur="commitName"
        @keydown.enter.prevent="commitName(), returnFocus()"
        @keydown.esc="cancelRename"
      />
      <template v-else>
        <h2 class="text-lg font-semibold wrap-anywhere">
          {{ dimension.name }}
        </h2>
        <span class="ml-1.5 text-sm text-muted-foreground">
          {{ dimension.categories.length }}
        </span>
        <Button
          ref="renameButton"
          type="button"
          variant="ghost"
          size="icon"
          class="shrink-0"
          aria-label="Rename dimension"
          @click="startRename"
        >
          <Pencil />
        </Button>
      </template>
    </div>

    <!-- Shown for the only dimension too: a one-dimension contest may be played fully blind. -->
    <div class="flex items-center gap-2">
      <Switch
        :id="`dimension-optional-${dimension.id}`"
        :model-value="dimension.optional"
        @update:model-value="setOptional"
      />
      <Label :for="`dimension-optional-${dimension.id}`" class="text-sm">
        Optional
      </Label>
    </div>
    <div v-if="dimension.optional" class="flex items-center gap-2">
      <Label
        :for="`dimension-skip-multiplier-${dimension.id}`" class="
          text-sm text-muted-foreground
        "
      >
        Random ×
      </Label>
      <NumberField
        :id="`dimension-skip-multiplier-${dimension.id}`"
        :key="skipMultiplierFieldKey"
        :model-value="dimension.skipMultiplier"
        :min="0.01"
        :step="0.1"
        :step-snapping="false"
        class="w-32"
        @update:model-value="saveSkipMultiplier"
      >
        <NumberFieldContent>
          <NumberFieldDecrement />
          <NumberFieldInput />
          <NumberFieldIncrement />
        </NumberFieldContent>
      </NumberField>
    </div>

    <div class="flex items-center">
      <!-- The reason sits on a wrapper, because a disabled button does not react to the pointer. -->
      <span :title="copyBlockReason">
        <Button
          type="button"
          variant="ghost"
          class="px-3"
          :disabled="copyBlockReason !== undefined"
          :aria-description="copyBlockReason"
          @click="emit('copy')"
        >
          <Copy />
          Copy from contest
        </Button>
      </span>
      <Button
        v-if="!isOnly"
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Remove dimension"
        @click="requestRemove"
      >
        <Trash2 />
      </Button>
    </div>

    <AlertDialog v-model:open="confirmRemoveOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove dimension?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the "{{ dimension.name }}" dimension and deletes its
            {{ countLabel(dimension.categories.length, 'category', 'categories') }} for good.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction @click="removeDimension">
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
