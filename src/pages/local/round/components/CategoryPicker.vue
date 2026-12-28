<script setup lang="ts">
import type { LocalGameTeam } from '@/db/schemas'
import type { PickBlockReason } from '@/engine'
import type { PickerDimension } from '@/pages/local/stores/categoryPicker'
import { useWindowSize } from '@vueuse/core'
import { computed, ref } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Button } from '@/components/ui/button'
import { Breakpoint } from '@/consts'
import { hasPick } from '../pickerTiles'
import AddTeamInline from './AddTeamInline.vue'
import CheatInput from './CheatInput.vue'
import PickerColumns from './PickerColumns.vue'
import PickerSteps from './PickerSteps.vue'
import TeamTurnBar from './TeamTurnBar.vue'

const props = defineProps<{
  dimensions: PickerDimension[]
  /** What the complete selection is worth; `undefined` while some dimension has no pick. */
  selectionPoints: number | undefined
  selectionBlockReason: PickBlockReason | 'incomplete' | null
  teams: LocalGameTeam[]
  currentTeamId: string | undefined
}>()

const emit = defineEmits<{
  /** `null` takes the dimension's pick back. */
  select: [dimensionId: string, categoryId: string | null]
  play: []
  selectTeam: [teamId: string]
  toggleTeamDisabled: [teamId: string]
  addTeam: [name: string]
}>()

const { width: screenWidth } = useWindowSize()
const hasColumns = computed(() => screenWidth.value >= Breakpoint.MD)

const hasCategories = computed(() =>
  props.dimensions.some(dimension => dimension.categories.length > 0),
)

// With one dimension a pick is already the whole combination: one click deals.
const isSingleDimension = computed(() => props.dimensions.length === 1)

const activeDimensionId = ref<string>()

const currentTeam = computed(() =>
  props.teams.find(t => t.id === props.currentTeamId),
)

const pickedDimensions = computed(() => props.dimensions.filter(hasPick))

/** Stands in for "Play" on the disabled button, so no extra line appears and vanishes under it. */
const blockLabel = computed(() => {
  switch (props.selectionBlockReason) {
    case 'incomplete': {
      const missing = props.dimensions.filter(dimension => !hasPick(dimension))
      return missing.length === 1
        ? `Pick ${missing[0].name}`
        : `Pick ${missing.length} more`
    }
    case 'no-tracks':
      return 'No tracks left for this combination'
    case 'limit':
      return 'This combination is blocked by the category limit'
    default:
      return ''
  }
})

function handleSelect(dimensionId: string, value: string | null) {
  emit('select', dimensionId, value)
  if (isSingleDimension.value)
    emit('play')
}

function handleClear() {
  for (const dimension of pickedDimensions.value)
    emit('select', dimension.id, null)
  activeDimensionId.value = props.dimensions[0].id
}
</script>

<template>
  <div
    class="
      flex w-full flex-col gap-2.5
      md:gap-6
    "
  >
    <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-2.5">
      <h2
        class="
          max-w-full text-[22px] leading-[1.15] font-bold wrap-break-word
          md:text-[clamp(24px,min(2.08vw,3.57vh),46px)]
        "
      >
        <template v-if="currentTeam">
          <span
            class="
              my-[-0.1em] inline-block max-w-48 truncate py-[0.1em] align-bottom
              text-primary
              md:max-w-md
            "
          >{{ currentTeam.name }}</span>
          picks a category
        </template>
        <template v-else>
          Pick a category
        </template>
      </h2>
      <div
        class="
          flex max-w-full flex-wrap items-start gap-x-3 gap-y-1
          max-md:w-full
        "
      >
        <TeamTurnBar
          v-if="teams.length > 0"
          :teams="teams"
          :current-team-id="currentTeamId"
          show-disable-control
          @select="(id) => emit('selectTeam', id)"
          @toggle-disabled="(id: string) => emit('toggleTeamDisabled', id)"
        />
        <AddTeamInline @add="emit('addTeam', $event)" />
        <CheatInput />
      </div>
    </div>

    <div
      v-if="!hasCategories"
      class="text-center text-muted-foreground"
    >
      No categories available
    </div>
    <PickerColumns
      v-else-if="hasColumns"
      class="min-h-0 flex-1"
      :dimensions="dimensions"
      @select="handleSelect"
    />
    <PickerSteps
      v-else
      v-model:active-id="activeDimensionId"
      class="min-h-0 flex-1"
      :dimensions="dimensions"
      @select="handleSelect"
    />

    <div
      v-if="hasCategories && !isSingleDimension"
      class="flex items-center justify-center gap-3"
    >
      <!-- Tall enough for a two-line reason, so the tiles do not resize along with the label. -->
      <Button
        type="button"
        :variant="blockLabel ? 'secondary' : 'default'"
        class="
          h-auto min-h-17 max-w-md flex-1 gap-4 px-6 py-2 text-3xl font-bold
          whitespace-normal
          disabled:opacity-100
          [&_svg]:size-7
        "
        :disabled="selectionBlockReason !== null"
        data-testid="play-combination"
        @click="emit('play')"
      >
        <span
          v-if="blockLabel"
          class="
            line-clamp-2 text-base/tight wrap-anywhere
            md:text-xl/tight
          "
        >{{ blockLabel }}</span>
        <template v-else>
          Play
          <PointsDisplay
            v-if="selectionPoints !== undefined"
            :points="selectionPoints"
          />
        </template>
      </Button>
      <Button
        type="button"
        variant="outline"
        class="h-11"
        :disabled="pickedDimensions.length === 0"
        data-testid="clear-selection"
        @click="handleClear"
      >
        Clear
      </Button>
    </div>
  </div>
</template>
