<script setup lang="ts">
import type { AcceptableValue } from 'reka-ui'
import type { LocalGameTeam } from '@/db/schemas'
import type { PickBlockReason, PickerCategory, PickerDimension } from '@/pages/local/stores/localGame'
import { useBreakpoints } from '@vueuse/core'
import { computed } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Breakpoint } from '@/consts'
import AddTeamInline from './AddTeamInline.vue'
import CategoryProgressRing from './CategoryProgressRing.vue'
import CheatInput from './CheatInput.vue'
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
  Math.max(baseCols.value, Math.ceil((singleDimension.value?.categories.length ?? 0) / MAX_ROWS)),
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

/** "Medium · Series" — the selected categories in dimension order, once every dimension has one. */
const selectionName = computed(() => {
  const names = props.dimensions.map(dimension =>
    dimension.categories.find(category => category.selected)?.displayName,
  )
  return names.every(name => name !== undefined)
    ? names.join(' · ')
    : undefined
})

const blockMessage = computed(() => {
  switch (props.selectionBlockReason) {
    case 'incomplete':
      return 'Pick one category in every dimension'
    case 'no-tracks':
      return 'No tracks left for this combination'
    case 'limit':
      return 'This combination is blocked by the category limit'
    default:
      return ''
  }
})

function handleCardClick(dimensionId: string, category: PickerCategory) {
  if (category.disabledReason !== null)
    return
  emit('select', dimensionId, category.id)
  emit('play')
}

function handleChipChange(dimensionId: string, value: AcceptableValue | AcceptableValue[] | undefined) {
  // A single-type group reports a click on the selected item as an empty value.
  emit('select', dimensionId, typeof value === 'string' && value !== ''
    ? value
    : null)
}

function selectedIn(dimension: PickerDimension): string {
  return dimension.categories.find(category => category.selected)?.id ?? ''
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
      class="min-h-0 flex-1"
    >
      <div
        class="
          grid gap-3
          lg:gap-4
        "
        :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }"
      >
        <Card
          v-for="category in singleDimension.categories"
          :key="category.id"
          class="transition" :class="[
            category.disabledReason === null
              ? `
                cursor-pointer
                hover:border-primary
              `
              : 'pointer-events-none opacity-40',
          ]"
          :data-testid="`category-${category.id}`"
          @click="handleCardClick(singleDimension.id, category)"
        >
          <CardContent
            class="
              relative flex flex-col items-center gap-3 p-4 text-center
              lg:p-6
            "
          >
            <Badge
              variant="secondary" class="
                absolute top-3 right-3 px-3 py-1 text-xl
                lg:px-3 lg:py-1 lg:text-2xl
              "
            >
              <PointsDisplay v-if="category.points !== undefined" :points="category.points" icon-class="size-5 lg:size-6" />
              <template v-else>
                ×{{ category.multiplier }}
              </template>
            </Badge>
            <CategoryProgressRing :current="category.count" :initial="category.initialCount" />
            <span
              class="
                text-lg font-semibold
                lg:text-2xl
              "
            >{{ category.displayName }}</span>
            <span
              v-if="category.description"
              class="
                text-xs text-muted-foreground
                lg:text-sm
              "
            >
              {{ category.description }}
            </span>
          </CardContent>
        </Card>
      </div>
    </ScrollArea>

    <template v-else>
      <ScrollArea class="min-h-0 flex-1">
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
            <ToggleGroup
              type="single"
              variant="outline"
              class="flex-wrap justify-start gap-2"
              :model-value="selectedIn(dimension)"
              @update:model-value="(value) => handleChipChange(dimension.id, value)"
            >
              <ToggleGroupItem
                v-for="category in dimension.categories"
                :key="category.id"
                :value="category.id"
                :disabled="category.disabledReason === 'no-tracks'"
                :title="category.disabledReason === 'limit' ? 'Blocked by the category limit' : category.description"
                class="
                  h-auto gap-2 py-2
                  data-[state=on]:bg-primary
                  data-[state=on]:text-primary-foreground
                  lg:px-5 lg:py-3 lg:text-xl
                "
                :class="category.disabledReason === 'limit' ? 'opacity-60' : ''"
                :data-testid="`category-${category.id}`"
              >
                <span class="font-semibold">{{ category.displayName }}</span>
                <span class="
                  text-xs opacity-80
                  lg:text-base
                "
                >×{{ category.multiplier }}</span>
                <Badge variant="secondary" class="tabular-nums">
                  {{ category.count }}
                </Badge>
              </ToggleGroupItem>
            </ToggleGroup>
          </section>
        </div>
      </ScrollArea>

      <div class="flex flex-col items-center gap-2">
        <Button
          type="button"
          size="lg"
          class="
            h-auto max-w-full py-2 whitespace-normal
            lg:text-xl
          "
          :disabled="selectionBlockReason !== null"
          data-testid="play-combination"
          @click="emit('play')"
        >
          <template v-if="selectionName !== undefined && selectionPoints !== undefined">
            Play: {{ selectionName }} =
            <PointsDisplay :points="selectionPoints" icon-class="size-4 lg:size-5" />
          </template>
          <template v-else>
            Play
          </template>
        </Button>
        <p
          v-if="blockMessage"
          class="text-sm text-muted-foreground"
          data-testid="play-block-reason"
        >
          {{ blockMessage }}
        </p>
      </div>
    </template>
  </div>
</template>
