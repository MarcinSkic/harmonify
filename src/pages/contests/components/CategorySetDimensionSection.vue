<script setup lang="ts">
import type { Category, CategoryDimension, CategorySet } from '@/db/schemas'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from '@lucide/vue'
import { computed, ref, shallowRef, watch } from 'vue'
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
import { useCategorySetsStore } from '@/stores'
import CategoryEditDialog from './CategoryEditDialog.vue'

const props = defineProps<{
  categorySet: CategorySet
  dimension: CategoryDimension
  /**
   * `false` for the only dimension of a set: it can be neither renamed meaningfully (the picker
   * shows no dimension names then) nor removed, so its name input and remove button are left out.
   * The Optional row stays — a one-dimension set may still be played blind.
   */
  showHeader: boolean
}>()

const categorySetsStore = useCategorySetsStore()

const categories = computed(() => props.dimension.categories)

const editOpen = ref(false)
const editing = shallowRef<Category | null>(null)

function openCreate() {
  editing.value = null
  editOpen.value = true
}

function openEdit(category: Category) {
  editing.value = category
  editOpen.value = true
}

const confirmRemoveOpen = ref(false)

const draftName = ref(props.dimension.name)
watch(() => props.dimension.name, (name) => {
  draftName.value = name
})

async function commitName() {
  const name = draftName.value.trim()
  if (name === props.dimension.name) {
    draftName.value = name
    return
  }
  try {
    await categorySetsStore.updateDimension(props.categorySet.id, props.dimension.id, { name })
  }
  catch (err) {
    draftName.value = props.dimension.name
    toast.error(`Failed to rename dimension: ${(err as Error).message}`)
  }
}

async function setOptional(optional: boolean) {
  try {
    await categorySetsStore.updateDimension(props.categorySet.id, props.dimension.id, { optional })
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
    await categorySetsStore.updateDimension(props.categorySet.id, props.dimension.id, { skipMultiplier: value })
  }
  catch (err) {
    skipMultiplierFieldKey.value++
    toast.error(`Failed to save random multiplier: ${(err as Error).message}`)
  }
}

async function removeDimension() {
  try {
    await categorySetsStore.removeDimension(props.categorySet.id, props.dimension.id)
  }
  catch (err) {
    toast.error(`Failed to remove dimension: ${(err as Error).message}`)
  }
}

/** An empty dimension goes straight away; one holding categories asks first. */
function requestRemove() {
  if (categories.value.length === 0)
    removeDimension()
  else
    confirmRemoveOpen.value = true
}

async function moveUp(categoryId: string) {
  try {
    await categorySetsStore.moveUp(props.categorySet.id, categoryId)
  }
  catch (err) {
    toast.error(`Failed to move category: ${(err as Error).message}`)
  }
}

async function moveDown(categoryId: string) {
  try {
    await categorySetsStore.moveDown(props.categorySet.id, categoryId)
  }
  catch (err) {
    toast.error(`Failed to move category: ${(err as Error).message}`)
  }
}

const confirmRemoveCategoryOpen = ref(false)
const removing = shallowRef<Category | null>(null)

function requestRemoveCategory(category: Category) {
  removing.value = category
  confirmRemoveCategoryOpen.value = true
}

async function removeCategory() {
  if (!removing.value)
    return
  try {
    await categorySetsStore.removeCategory(props.categorySet.id, removing.value.id)
  }
  catch (err) {
    toast.error(`Failed to delete category: ${(err as Error).message}`)
  }
}
</script>

<template>
  <section class="flex flex-col gap-1" :data-testid="`dimension-${dimension.id}`">
    <div v-if="showHeader" class="mb-1 flex items-center gap-2">
      <Input
        v-model="draftName"
        aria-label="Dimension name"
        class="h-8 flex-1 font-semibold"
        @blur="commitName"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
        @keydown.esc="draftName = dimension.name"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-8 shrink-0"
        aria-label="Remove dimension"
        @click="requestRemove"
      >
        <Trash2 class="size-4" />
      </Button>
    </div>

    <!-- Shown for the only dimension too: a one-dimension set may be played fully blind. -->
    <div class="mb-1 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2">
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
        <Label :for="`dimension-skip-multiplier-${dimension.id}`" class="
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
          aria-label="Random multiplier"
          @update:model-value="saveSkipMultiplier"
        >
          <NumberFieldContent>
            <NumberFieldDecrement />
            <NumberFieldInput />
            <NumberFieldIncrement />
          </NumberFieldContent>
        </NumberField>
      </div>
    </div>

    <div
      v-if="categories.length === 0"
      class="py-3 text-center text-sm text-muted-foreground"
    >
      {{ showHeader ? 'No categories in this dimension.' : 'No categories in this set.' }}
    </div>
    <div
      v-for="(category, index) in categories"
      :key="category.id"
      class="
        flex items-center gap-2 rounded-md px-2 py-1
        hover:bg-muted/50
      "
    >
      <div class="flex flex-col gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-6"
          aria-label="Move up"
          :disabled="index === 0"
          @click="moveUp(category.id)"
        >
          <ArrowUp class="size-3" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-6"
          aria-label="Move down"
          :disabled="index === categories.length - 1"
          @click="moveDown(category.id)"
        >
          <ArrowDown class="size-3" />
        </Button>
      </div>
      <span class="min-w-0 flex-1 truncate text-sm">
        {{ category.displayName }}
      </span>
      <span class="shrink-0 text-xs text-muted-foreground">
        ×{{ category.multiplier }}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7 shrink-0"
        aria-label="Edit category"
        @click="openEdit(category)"
      >
        <Pencil class="size-3" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7 shrink-0"
        aria-label="Delete category"
        @click="requestRemoveCategory(category)"
      >
        <X class="size-3" />
      </Button>
    </div>

    <Button
      type="button"
      variant="outline"
      size="sm"
      class="mt-2 gap-2 self-start"
      @click="openCreate"
    >
      <Plus class="size-3" />
      Add category
    </Button>
    <CategoryEditDialog
      v-model:open="editOpen"
      :category-set="categorySet"
      :dimension-id="dimension.id"
      :category="editing"
    />

    <AlertDialog v-model:open="confirmRemoveCategoryOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete category?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the "{{ removing?.displayName }}" category for good.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction @click="removeCategory">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog v-model:open="confirmRemoveOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove dimension?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the "{{ dimension.name }}" dimension and deletes its
            {{ categories.length }} {{ categories.length === 1 ? 'category' : 'categories' }} for good.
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
  </section>
</template>
