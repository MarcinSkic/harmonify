<script setup lang="ts">
import type { CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import type { DimensionWithMembers } from '@/stores'
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from '@lucide/vue'
import { computed, ref, shallowRef } from 'vue'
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { useCategorySetsStore } from '@/stores'
import CategorySetMemberList from './CategorySetMemberList.vue'
import MinDistanceEditDialog from './MinDistanceEditDialog.vue'
import MinDistanceList from './MinDistanceList.vue'
import ValueLimitationEditDialog from './ValueLimitationEditDialog.vue'
import ValueLimitationList from './ValueLimitationList.vue'

const props = defineProps<{
  categorySet: CategorySet
  dimensions: DimensionWithMembers[]
}>()

const emit = defineEmits<{
  edit: []
  delete: []
}>()

const categorySetsStore = useCategorySetsStore()

const expanded = ref(false)

const memberCount = computed(() => props.dimensions.reduce((sum, d) => sum + d.members.length, 0))

/**
 * A cleared field (`undefined`) is not a value to save — the field is re-keyed back to the stored
 * number instead, since the NumberField keeps showing what was typed otherwise.
 */
const basePointsFieldKey = ref(0)

async function saveBasePoints(value: number | undefined) {
  if (value === props.categorySet.basePoints)
    return
  if (value === undefined || Number.isNaN(value)) {
    basePointsFieldKey.value++
    return
  }
  try {
    await categorySetsStore.setBasePoints(props.categorySet.id, value)
  }
  catch (err) {
    basePointsFieldKey.value++
    toast.error(`Failed to save base points: ${(err as Error).message}`)
  }
}

const valueLimitations = computed(() => props.categorySet.valueLimitations ?? [])

const limitDialogOpen = ref(false)
const editingLimitation = shallowRef<FieldLimitation | null>(null)

function openLimitationCreate() {
  editingLimitation.value = null
  limitDialogOpen.value = true
}

function openLimitationEdit(limitation: FieldLimitation) {
  editingLimitation.value = limitation
  limitDialogOpen.value = true
}

// Sets stored before this field existed have no `minDistances` at all — rows come straight out of
// Dexie, so the schema default never fires.
const minDistances = computed(() => props.categorySet.minDistances ?? [])

const distanceDialogOpen = ref(false)
const editingDistance = shallowRef<FieldMinDistance | null>(null)

function openDistanceCreate() {
  editingDistance.value = null
  distanceDialogOpen.value = true
}

function openDistanceEdit(distance: FieldMinDistance) {
  editingDistance.value = distance
  distanceDialogOpen.value = true
}
</script>

<template>
  <Card>
    <CardHeader class="flex flex-row items-center gap-3 space-y-0 p-4">
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-2 text-left"
        @click="expanded = !expanded"
      >
        <ChevronDown
          v-if="expanded"
          class="size-4 shrink-0 text-muted-foreground"
        />
        <ChevronUp
          v-else
          class="size-4 shrink-0 text-muted-foreground"
        />
        <span class="truncate font-semibold">{{ categorySet.name }}</span>
        <span class="shrink-0 text-sm text-muted-foreground">
          {{ memberCount }} {{ memberCount === 1 ? 'category' : 'categories' }}
          <template v-if="dimensions.length > 1">
            · {{ dimensions.length }} dimensions
          </template>
          <template v-if="valueLimitations.length > 0">
            · {{ valueLimitations.length }} {{ valueLimitations.length === 1 ? 'limit' : 'limits' }}
          </template>
          <template v-if="minDistances.length > 0">
            · {{ minDistances.length }} {{ minDistances.length === 1 ? 'distance' : 'distances' }}
          </template>
        </span>
      </button>

      <div class="flex shrink-0 items-center gap-2">
        <Label
          :for="`base-points-${categorySet.id}`"
          class="
            hidden text-sm text-muted-foreground
            sm:inline
          "
        >
          Base points
        </Label>
        <NumberField
          :id="`base-points-${categorySet.id}`"
          :key="basePointsFieldKey"
          :model-value="categorySet.basePoints"
          :min="0.01"
          :step="5"
          :step-snapping="false"
          class="w-32"
          aria-label="Base points"
          @update:model-value="saveBasePoints"
        >
          <NumberFieldContent>
            <NumberFieldDecrement />
            <NumberFieldInput />
            <NumberFieldIncrement />
          </NumberFieldContent>
        </NumberField>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-8 shrink-0"
        @click="emit('edit')"
      >
        <Pencil class="size-4" />
      </Button>

      <AlertDialog>
        <AlertDialogTrigger as-child>
          <Button
            type="button" variant="ghost" size="icon" class="size-8 shrink-0"
          >
            <Trash2 class="size-4" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete set?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the "{{ categorySet.name }}" set and unlinks it from all playlists.
              Categories themselves are not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction @click="emit('delete')">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CardHeader>

    <CardContent v-if="expanded" class="px-4 pb-4">
      <CategorySetMemberList
        :set-id="props.categorySet.id"
        :dimensions="dimensions"
      />

      <div class="mt-4 border-t pt-4">
        <h4 class="text-sm font-semibold">
          Value limits
        </h4>
        <ValueLimitationList
          class="mt-2"
          :set-id="props.categorySet.id"
          :limitations="valueLimitations"
          @edit="openLimitationEdit"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="mt-3 gap-2"
          @click="openLimitationCreate"
        >
          <Plus class="size-3" />
          Add limit
        </Button>
        <ValueLimitationEditDialog
          v-model:open="limitDialogOpen"
          :category-set="props.categorySet"
          :limitation="editingLimitation"
        />
      </div>

      <div class="mt-4 border-t pt-4">
        <h4 class="text-sm font-semibold">
          Minimum distance
        </h4>
        <MinDistanceList
          class="mt-2"
          :set-id="props.categorySet.id"
          :distances="minDistances"
          @edit="openDistanceEdit"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="mt-3 gap-2"
          @click="openDistanceCreate"
        >
          <Plus class="size-3" />
          Add distance
        </Button>
        <MinDistanceEditDialog
          v-model:open="distanceDialogOpen"
          :category-set="props.categorySet"
          :min-distance="editingDistance"
        />
      </div>
    </CardContent>
  </Card>
</template>
