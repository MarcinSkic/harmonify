<script setup lang="ts">
import type { LocalGameTeam } from '@/db/schemas'
import type { PickBlockReason, PickerCategory, PickerDimension } from '@/pages/local/stores/localGame'
import { useBreakpoints } from '@vueuse/core'
import { computed } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Breakpoint } from '@/consts'
import { SKIP } from '@/pages/local/engine/categoryPool'
import AddTeamInline from './AddTeamInline.vue'
import CategoryCard from './CategoryCard.vue'
import CheatInput from './CheatInput.vue'
import RandomCategoryCard from './RandomCategoryCard.vue'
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
const MAX_ROWS = 4

// One dimension plays exactly as before dimensions existed: a grid of cards, one click deals.
const singleDimension = computed(() => props.dimensions.length === 1
  ? props.dimensions[0]
  : undefined)

const categoryCount = computed(() =>
  props.dimensions.reduce((count, dimension) => count + dimension.categories.length, 0),
)

// The Random tile of an optional dimension takes a cell of the grid like a category.
const singleDimensionTileCount = computed(() => singleDimension.value
  ? singleDimension.value.categories.length + (singleDimension.value.random ? 1 : 0)
  : 0)

const breakpoints = useBreakpoints({
  sm: Breakpoint.SM,
  md: Breakpoint.MD,
  lg: Breakpoint.LG,
  xl: Breakpoint.XL,
})

const baseCols = computed(() => {
  if (breakpoints.greaterOrEqual('md').value)
    return 4
  if (breakpoints.greaterOrEqual('sm').value)
    return 3
  return 2
})

const cols = computed(() =>
  Math.max(baseCols.value, Math.ceil(singleDimensionTileCount.value / MAX_ROWS)),
)

const columnWidth = computed(() => {
  if (breakpoints.greaterOrEqual('xl').value)
    return 420
  if (breakpoints.greaterOrEqual('lg').value)
    return 340
  return 240
})

const containerMaxWidth = computed(() => `${cols.value * columnWidth.value}px`)

const currentTeam = computed(() =>
  props.teams.find(t => t.id === props.currentTeamId),
)

/** Stands in for "Play" on the disabled button, so no extra line appears and vanishes under it. */
const blockLabel = computed(() => {
  switch (props.selectionBlockReason) {
    case 'incomplete':
      return 'Pick a category or Random in every dimension'
    case 'no-tracks':
      return 'No tracks left for this combination'
    case 'limit':
      return 'This combination is blocked by the category limit'
    default:
      return ''
  }
})

/** A tile's state the click handlers read — the same on a category tile and on a Random tile. */
type TileState = Pick<PickerCategory, 'selected' | 'disabledReason'>

/** `value` is a category id, or `SKIP` for the Random tile. */
function handleCardClick(dimensionId: string, value: string, tile: TileState) {
  if (tile.disabledReason !== null)
    return
  emit('select', dimensionId, value)
  emit('play')
}

// A limit-blocked category stays selectable here: a pick in another dimension may still lift it.
function handleToggle(dimensionId: string, value: string, tile: TileState) {
  if (tile.disabledReason === 'no-tracks' && !tile.selected)
    return
  emit('select', dimensionId, tile.selected
    ? null
    : value)
}
</script>

<template>
  <div
    class="flex w-full flex-col gap-4"
    :style="{ maxWidth: containerMaxWidth }"
  >
    <div class="flex flex-wrap items-center justify-center gap-3">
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

    <h2
      class="
        text-center text-2xl font-bold wrap-break-word
        lg:text-4xl
      "
    >
      <template v-if="currentTeam">
        <span
          class="
            inline-block max-w-xs truncate align-bottom text-primary
            lg:max-w-md
          "
        >{{ currentTeam.name }}</span>
        picks a category
      </template>
      <template v-else>
        Pick a category
      </template>
    </h2>
    <div
      v-if="categoryCount === 0"
      class="text-center text-muted-foreground"
    >
      No categories available
    </div>

    <ScrollArea
      v-else-if="singleDimension"
      class="min-h-0 flex-1 select-none"
    >
      <div
        class="
          grid gap-3
          lg:gap-4
        "
        :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }"
      >
        <RandomCategoryCard
          v-if="singleDimension.random"
          :tile="singleDimension.random"
          :dimension-id="singleDimension.id"
          badge="points"
          :disabled="singleDimension.random.disabledReason !== null"
          @click="handleCardClick(singleDimension.id, SKIP, singleDimension.random)"
        />
        <CategoryCard
          v-for="category in singleDimension.categories"
          :key="category.id"
          :category="category"
          badge="points"
          :disabled="category.disabledReason !== null"
          @click="handleCardClick(singleDimension.id, category.id, category)"
        />
      </div>
    </ScrollArea>

    <template v-else>
      <ScrollArea class="min-h-0 flex-1 select-none">
        <div
          class="
            flex flex-col gap-4
            lg:gap-6
          "
        >
          <section
            v-for="dimension in dimensions"
            :key="dimension.id"
            class="flex flex-col gap-2"
            :data-testid="`dimension-${dimension.id}`"
          >
            <h3
              class="
                text-sm font-semibold text-muted-foreground uppercase
                lg:text-lg
              "
            >
              {{ dimension.name }}
            </h3>
            <div
              class="
                grid gap-3
                lg:gap-4
              "
              :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }"
            >
              <RandomCategoryCard
                v-if="dimension.random"
                :tile="dimension.random"
                :dimension-id="dimension.id"
                badge="multiplier"
                toggle
                :disabled="dimension.random.disabledReason === 'no-tracks' && !dimension.random.selected"
                @click="handleToggle(dimension.id, SKIP, dimension.random)"
              />
              <CategoryCard
                v-for="category in dimension.categories"
                :key="category.id"
                :category="category"
                badge="multiplier"
                toggle
                :disabled="category.disabledReason === 'no-tracks' && !category.selected"
                @click="handleToggle(dimension.id, category.id, category)"
              />
            </div>
          </section>
        </div>
      </ScrollArea>

      <div class="flex flex-col items-center gap-2">
        <!-- Fixed size, so the button does not jump between a reason and "Play" with points. -->
        <Button
          type="button"
          size="lg"
          class="
            h-auto min-h-20 w-72 max-w-full gap-4 px-6 py-3 text-3xl font-bold
            whitespace-normal
            lg:min-h-28 lg:w-md lg:px-10 lg:py-5 lg:text-5xl
            [&_svg]:size-7
            lg:[&_svg]:size-11
          "
          :disabled="selectionBlockReason !== null"
          data-testid="play-combination"
          @click="emit('play')"
        >
          <span
            v-if="blockLabel"
            class="
              text-lg
              lg:text-2xl
            "
          >{{ blockLabel }}</span>
          <template v-else>
            Play
            <PointsDisplay
              v-if="selectionPoints !== undefined"
              :points="selectionPoints"
              icon-class="size-7 lg:size-11"
            />
          </template>
        </Button>
      </div>
    </template>
  </div>
</template>
