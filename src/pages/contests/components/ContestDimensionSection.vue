<script setup lang="ts">
import type { CategoryMove } from './CategoryTile.vue'
import type { CategoryDrag } from './useCategoryDrag'
import type { Contest } from '@/db/schemas'
import type { Category, CategoryDimension } from '@/engine'
import { Plus } from '@lucide/vue'
import { computed, ref, shallowRef, useTemplateRef } from 'vue'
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
import { useContestsStore } from '@/stores'
import { focusMenuOf, neighbourOf } from '../menuFocus'
import CategoryEditDialog from './CategoryEditDialog.vue'
import CategoryTile from './CategoryTile.vue'
import ContestDimensionHeader from './ContestDimensionHeader.vue'
import CopyCategoriesDialog from './CopyCategoriesDialog.vue'

const props = defineProps<{
  contest: Contest
  dimension: CategoryDimension
  drag: CategoryDrag
}>()

const emit = defineEmits<{
  move: [categoryId: string, dimensionId: string, index: number]
  /** Already saved by the edit dialog, which has closed since. */
  moved: [categoryId: string, dimensionId: string]
}>()

const contestsStore = useContestsStore()

const categories = computed(() => props.dimension.categories)

/** Everywhere the menu can send a category; for a keyboard and a touch screen, which cannot drag. */
function movesOf(index: number): CategoryMove[] {
  const { id } = props.dimension
  const moves: CategoryMove[] = []
  if (index > 0)
    moves.push({ label: 'Move earlier', dimensionId: id, index: index - 1 })
  if (index < categories.value.length - 1)
    moves.push({ label: 'Move later', dimensionId: id, index: index + 1 })
  for (const other of props.contest.dimensions) {
    if (other.id !== id)
      moves.push({ label: `Move to ${other.name}`, dimensionId: other.id, index: other.categories.length })
  }
  return moves
}

/** The part of the drag that concerns this dimension, `null` while it is elsewhere. */
const drop = computed(() => {
  const target = props.drag.target.value
  return target?.dimensionId === props.dimension.id
    ? target
    : null
})

function markerOf(index: number): 'before' | 'after' | null {
  return drop.value?.spot?.tile === index
    ? drop.value.spot.side
    : null
}

const editOpen = ref(false)
const editing = shallowRef<Category | null>(null)

function openEditor(category: Category | null) {
  editing.value = category
  editOpen.value = true
}

const copyOpen = ref(false)

const confirmRemoveOpen = ref(false)
const removing = shallowRef<Category | null>(null)

const section = useTemplateRef('section')
const addButton = useTemplateRef('addButton')
let focusAfterRemoveId = ''

function requestRemove(category: Category) {
  removing.value = category
  focusAfterRemoveId = category.id
  confirmRemoveOpen.value = true
}

async function removeCategory() {
  if (!removing.value)
    return
  focusAfterRemoveId = neighbourOf(categories.value, removing.value.id)?.id ?? ''
  try {
    await contestsStore.removeCategory(props.contest.id, removing.value.id)
  }
  catch (err) {
    toast.error(`Failed to delete category: ${(err as Error).message}`)
  }
}

function returnFocus(event: Event) {
  event.preventDefault()
  if (!focusMenuOf(section.value, 'data-category-id', focusAfterRemoveId))
    addButton.value?.focus()
}
</script>

<template>
  <section
    ref="section"
    class="flex flex-col gap-3"
    :data-testid="`dimension-${dimension.id}`"
    @dragover="drag.over($event, dimension.id)"
    @dragleave="drag.leave"
    @drop="drag.drop($event, dimension.id)"
  >
    <ContestDimensionHeader
      :contest-id="contest.id"
      :dimension="dimension"
      :is-only="contest.dimensions.length === 1"
      @copy="copyOpen = true"
    />

    <div class="
      grid grid-cols-[repeat(auto-fill,minmax(max(160px,18%),1fr))] gap-3
    "
    >
      <CategoryTile
        v-for="(category, index) in categories"
        :key="category.id"
        :category="category"
        :moves="movesOf(index)"
        :marker="markerOf(index)"
        :class="drag.draggedId.value === category.id ? 'opacity-50' : ''"
        draggable="true"
        :data-category-id="category.id"
        @dragstart="drag.start($event, category.id)"
        @dragend="drag.end"
        @edit="openEditor(category)"
        @delete="requestRemove(category)"
        @move="move => emit('move', category.id, move.dimensionId, move.index)"
      />
      <button
        ref="addButton"
        type="button"
        class="
          flex min-h-24 items-center justify-center gap-2 rounded-lg border
          border-dashed border-slate-600 text-sm font-medium
          text-muted-foreground transition-colors
          hover:bg-accent hover:text-accent-foreground
          focus-visible:ring-2 focus-visible:ring-ring
          focus-visible:outline-hidden
        "
        :class="drop && !drop.spot ? 'border-solid border-primary' : ''"
        @click="openEditor(null)"
      >
        <Plus class="size-4" />
        Add category
      </button>
    </div>

    <CategoryEditDialog
      v-model:open="editOpen"
      :contest="contest"
      :dimension-id="dimension.id"
      :category="editing"
      @moved="(categoryId, dimensionId) => emit('moved', categoryId, dimensionId)"
    />
    <CopyCategoriesDialog v-model:open="copyOpen" :contest="contest" :dimension="dimension" />

    <AlertDialog v-model:open="confirmRemoveOpen">
      <AlertDialogContent @close-auto-focus="returnFocus">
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
  </section>
</template>
