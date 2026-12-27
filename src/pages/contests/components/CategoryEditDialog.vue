<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import type { Category, CategoryMatch } from '@/engine'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { categorySchema } from '@/engine'
import { useContestsStore } from '@/stores'
import CategoryMatchEditor from './CategoryMatchEditor.vue'

const props = defineProps<{
  contest: Contest
  /** The dimension the edited category is in, or the one a new category is added from. */
  dimensionId: string
  /** The category to edit, `null` to add one. */
  category: Category | null
}>()

const emit = defineEmits<{
  /** Once the dialog has closed after sending an edited category to another dimension. */
  moved: [categoryId: string, dimensionId: string]
}>()

const open = defineModel<boolean>('open', { required: true })

const contestsStore = useContestsStore()

const isEditMode = computed(() => props.category !== null)

const displayName = ref('')
/** Where the category is saved to; picked in the form once the contest has several dimensions. */
const targetDimensionId = ref('')
let movedToDimensionId: string | null = null
const description = ref('')
/** `null` when the field is cleared — the schema default (×1) applies then. */
const multiplier = ref<number | null>(null)
/** `null` while the predicate editor holds an incomplete condition — saving is refused then. */
const match = ref<CategoryMatch | null>(null)
/**
 * The predicate editor seeds its rows from `match` at mount and never reads the model again, so it
 * is remounted to load another category. A counter, not the category id: two consecutive
 * "Add category" opens are both `null` and must still start from an empty row.
 */
const editorKey = ref(0)

watch(
  () => [open.value, props.category] as const,
  ([isOpen, category]) => {
    if (!isOpen)
      return

    editorKey.value++
    movedToDimensionId = null
    targetDimensionId.value = props.dimensionId

    if (category) {
      displayName.value = category.displayName
      description.value = category.description ?? ''
      multiplier.value = category.multiplier
      match.value = category.match
    }
    else {
      displayName.value = ''
      description.value = ''
      multiplier.value = null
      match.value = null
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!match.value) {
    toast.error('Add at least one complete condition')
    return
  }

  const payload = {
    displayName: displayName.value.trim(),
    description: description.value.trim() || undefined,
    multiplier: multiplier.value ?? undefined,
    match: match.value,
  }

  if (!payload.displayName) {
    toast.error('Display name is required')
    return
  }

  const duplicate = props.contest.dimensions
    .flatMap(dimension => dimension.categories)
    .find(c => c.displayName === payload.displayName && c.id !== props.category?.id)
  if (duplicate) {
    toast.error(`A category named "${payload.displayName}" already exists in this contest`)
    return
  }

  const validation = categorySchema
    .omit({ id: true })
    .safeParse(payload)

  if (!validation.success) {
    toast.error(validation.error.issues[0]?.message ?? 'Invalid category')
    return
  }

  try {
    if (props.category) {
      const dimensionId = targetDimensionId.value
      await contestsStore.updateCategory(props.contest.id, props.category.id, dimensionId, validation.data)
      if (dimensionId !== props.dimensionId)
        movedToDimensionId = dimensionId
    }
    else {
      await contestsStore.addCategory(props.contest.id, targetDimensionId.value, validation.data)
    }
    open.value = false
  }
  catch (err) {
    toast.error(`Failed to save category: ${(err as Error).message}`)
  }
}

/** The tile that opened the dialog is gone after a move, so there is nothing to return the focus to. */
function handleCloseAutoFocus(event: Event) {
  if (!props.category || !movedToDimensionId)
    return
  event.preventDefault()
  emit('moved', props.category.id, movedToDimensionId)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="
      max-h-dvh overflow-y-auto
      sm:max-w-2xl
    " @close-auto-focus="handleCloseAutoFocus"
    >
      <DialogHeader>
        <DialogTitle>{{ isEditMode ? 'Edit category' : 'Add category' }}</DialogTitle>
        <DialogDescription>
          Define which tracks belong to the category by matching their metadata.
        </DialogDescription>
      </DialogHeader>

      <form class="grid gap-4 py-2" @submit.prevent="handleSubmit">
        <div class="grid gap-2">
          <Label for="category-display-name">Display name</Label>
          <Input
            id="category-display-name"
            v-model="displayName"
            placeholder="e.g. OST"
            autocomplete="off"
          />
        </div>

        <div class="grid gap-2">
          <Label for="category-description">Description</Label>
          <Input
            id="category-description"
            v-model="description"
            placeholder="Optional tooltip shown in the game"
            autocomplete="off"
          />
        </div>

        <div class="grid gap-2">
          <Label>Conditions</Label>
          <CategoryMatchEditor :key="editorKey" v-model="match" />
        </div>

        <div class="flex flex-wrap gap-4">
          <div v-if="contest.dimensions.length > 1" class="
            grid min-w-0 flex-[1_1_200px] gap-2
          "
          >
            <Label for="category-dimension">Dimension</Label>
            <Select v-model="targetDimensionId">
              <SelectTrigger id="category-dimension">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="dimension in contest.dimensions"
                  :key="dimension.id"
                  :value="dimension.id"
                >
                  {{ dimension.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="grid gap-2">
            <Label for="category-multiplier">Points multiplier</Label>
            <NumberField
              id="category-multiplier"
              :model-value="multiplier ?? undefined"
              class="w-40"
              :min="0.01"
              :step="0.1"
              :step-snapping="false"
              @update:model-value="(v) => (multiplier = typeof v === 'number' && !Number.isNaN(v) ? v : null)"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput placeholder="×1" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
          </div>
        </div>
      </form>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          Cancel
        </Button>
        <Button type="button" @click="handleSubmit">
          {{ isEditMode ? 'Save' : 'Create' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
