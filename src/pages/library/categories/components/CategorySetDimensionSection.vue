<script setup lang="ts">
import type { Category, CategoryDimension, CategorySetMember } from '@/db/schemas'
import { ArrowDown, ArrowUp, Plus, Trash2, X } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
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
import { useCategoriesStore, useCategorySetsStore } from '@/stores'
import CategorySetCategoryPicker from './CategorySetCategoryPicker.vue'

const props = defineProps<{
  setId: string
  dimension: CategoryDimension
  /** This dimension's members, ordered within it. */
  members: CategorySetMember[]
  /** Every member of the set — the picker must not offer a category another dimension holds. */
  setMembers: CategorySetMember[]
  /**
   * `false` for the only dimension of a set: it can be neither renamed meaningfully (the picker
   * shows no dimension names then) nor removed, so its header is left out and the section looks
   * like the flat list sets had before dimensions.
   */
  showHeader: boolean
}>()

const categoriesStore = useCategoriesStore()
const categorySetsStore = useCategorySetsStore()

const memberCategories = computed<Array<{ member: CategorySetMember, category: Category | undefined }>>(() =>
  props.members.map(m => ({
    member: m,
    category: categoriesStore.categories.find(c => c.id === m.categoryId),
  })),
)

const pickerOpen = ref(false)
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
    await categorySetsStore.renameDimension(props.setId, props.dimension.id, name)
  }
  catch (err) {
    draftName.value = props.dimension.name
    toast.error(`Failed to rename dimension: ${(err as Error).message}`)
  }
}

async function removeDimension() {
  try {
    await categorySetsStore.removeDimension(props.setId, props.dimension.id)
  }
  catch (err) {
    toast.error(`Failed to remove dimension: ${(err as Error).message}`)
  }
}

/** An empty dimension goes straight away; one holding categories asks first. */
function requestRemove() {
  if (props.members.length === 0)
    removeDimension()
  else
    confirmRemoveOpen.value = true
}

async function moveUp(categoryId: string) {
  await categorySetsStore.moveUp(props.setId, categoryId)
}

async function moveDown(categoryId: string) {
  await categorySetsStore.moveDown(props.setId, categoryId)
}

async function remove(categoryId: string) {
  await categorySetsStore.removeCategory(props.setId, categoryId)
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

    <div
      v-if="members.length === 0"
      class="py-3 text-center text-sm text-muted-foreground"
    >
      {{ showHeader ? 'No categories in this dimension.' : 'No categories in this set.' }}
    </div>
    <div
      v-for="(item, index) in memberCategories"
      :key="item.member.id"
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
          @click="moveUp(item.member.categoryId)"
        >
          <ArrowUp class="size-3" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-6"
          aria-label="Move down"
          :disabled="index === members.length - 1"
          @click="moveDown(item.member.categoryId)"
        >
          <ArrowDown class="size-3" />
        </Button>
      </div>
      <span class="min-w-0 flex-1 truncate text-sm">
        {{ item.category?.displayName ?? item.member.categoryId }}
      </span>
      <span v-if="item.category" class="shrink-0 text-xs text-muted-foreground">
        ×{{ item.category.multiplier }}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7 shrink-0"
        aria-label="Remove category"
        @click="remove(item.member.categoryId)"
      >
        <X class="size-3" />
      </Button>
    </div>

    <Button
      type="button"
      variant="outline"
      size="sm"
      class="mt-2 gap-2 self-start"
      @click="pickerOpen = true"
    >
      <Plus class="size-3" />
      Add categories
    </Button>
    <CategorySetCategoryPicker
      v-model:open="pickerOpen"
      :set-id="setId"
      :dimension-id="dimension.id"
      :members="setMembers"
    />

    <AlertDialog v-model:open="confirmRemoveOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove dimension?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the "{{ dimension.name }}" dimension and takes its
            {{ members.length }} {{ members.length === 1 ? 'category' : 'categories' }} out of the set.
            Categories themselves are not deleted.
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
