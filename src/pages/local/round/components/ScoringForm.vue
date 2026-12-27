<script setup lang="ts">
import type { LocalGameSettings, LocalGameTeam } from '@/db/schemas'
import type { RoundTrack } from '@/pages/local/stores/navidromeTrack'
import { computed, reactive } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'
import { useLinkPreview } from '@/composables/useLinkPreview'
import { takeoverPoints } from '@/engine'
import { useCoverArt } from '@/pages/local/composables/useCoverArt'
import TrackDisplayWithCover from './TrackDisplayWithCover.vue'

const props = defineProps<{
  track: RoundTrack
  teams: LocalGameTeam[]
  currentTeamId: string | undefined
  takeoverTeamId?: string
  category?: { displayName: string, points?: number }
  trackCategories?: { displayName: string }[]
  settings: LocalGameSettings
}>()

const emit = defineEmits<{
  submit: [scores: Map<string, number>]
}>()
const categoryPoints = computed(() => props.category?.points)
const halfPoints = computed(() => categoryPoints.value !== undefined
  ? takeoverPoints(categoryPoints.value)
  : undefined)
const fullPlusBonusPoints = computed(() => categoryPoints.value !== undefined
  ? categoryPoints.value + props.settings.partialPoints
  : undefined)
const halfPlusBonusPoints = computed(() => halfPoints.value !== undefined
  ? halfPoints.value + props.settings.partialPoints
  : undefined)

const highlightedTeamId = computed(() => props.takeoverTeamId ?? props.currentTeamId)

const standardPoints = computed(() => props.settings.gameMode === 'random'
  ? props.settings.standardPoints
  : undefined)
const standardFullPlusBonusPoints = computed(() => standardPoints.value !== undefined
  ? standardPoints.value + props.settings.partialPoints
  : undefined)

const { blobUrl: previewImageUrl } = useLinkPreview(computed(() => props.track.previewImageUrl))
const { coverUrl, handleCoverError } = useCoverArt(() => props.track.coverArt)
const showAlbumAsBig = computed(() => !previewImageUrl.value && !!coverUrl.value)

const scores = reactive<Record<string, number>>(
  Object.fromEntries(props.teams.map(t => [t.id, 0])),
)

function buildScoresMap(): Map<string, number> {
  return new Map(Object.entries(scores))
}

function handleNextRound() {
  emit('submit', buildScoresMap())
}
</script>

<template>
  <div class="grid place-items-center gap-6">
    <div
      class="
        flex flex-wrap items-start justify-center gap-8
        lg:gap-12
      "
    >
      <div
        class="
          flex max-w-xs flex-col items-center gap-4
          lg:max-w-300
        "
      >
        <div
          v-if="trackCategories?.length || category"
          class="
            flex max-w-xs flex-wrap gap-2
            lg:max-w-170
          "
        >
          <Badge
            v-for="cat in trackCategories"
            :key="cat.displayName"
            variant="secondary"
            class="text-sm"
          >
            {{ cat.displayName }}
          </Badge>
          <template v-if="category">
            <Badge variant="secondary" class="text-sm font-semibold">
              {{ category.displayName }}
            </Badge>
            <Badge
              v-if="category.points !== undefined" variant="outline" class="
                text-sm
              "
            >
              <PointsDisplay :points="category.points" />
            </Badge>
          </template>
        </div>
        <img
          v-if="previewImageUrl"
          :src="previewImageUrl"
          alt="Link preview"
          class="
            max-h-100 max-w-full rounded-md object-cover
            lg:max-h-170 lg:min-w-170
          "
        >
        <img
          v-else-if="showAlbumAsBig"
          :src="coverUrl"
          alt="Album cover"
          class="
            max-h-100 max-w-full rounded-md object-cover
            lg:max-h-170
          "
          @error="handleCoverError"
        >
        <TrackDisplayWithCover
          :cover-art="track.coverArt"
          :hide-image="showAlbumAsBig"
          :title="track.name"
          :artists="track.artists"
        />
      </div>

      <div class="flex flex-col items-center gap-4">
        <div
          class="
            flex max-h-[calc(100dvh-14rem)] flex-col flex-wrap content-start
            gap-6
          "
        >
          <div
            v-for="team in teams" :key="team.id"
            class="flex flex-col items-center gap-2 rounded-md p-2 transition"
            :class="[
              team.id === highlightedTeamId ? 'ring-2 ring-primary' : '',
              team.disabled ? 'opacity-50' : '',
            ]"
          >
            <Label class="max-w-40 truncate text-base">{{ team.name }}</Label>
            <NumberField
              v-model:model-value="scores[team.id]"
              class="flex items-stretch gap-0"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput :data-testid="`team-score-${team.name}`" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <div
              v-if="categoryPoints !== undefined || standardPoints !== undefined" class="
                flex flex-wrap justify-center gap-1
              "
            >
              <template v-if="categoryPoints !== undefined">
                <Button
                  v-if="team.id === currentTeamId"
                  type="button" variant="outline" size="sm"
                  class="text-green-500"
                  @click="scores[team.id] = categoryPoints!"
                >
                  Full
                </Button>
                <Button
                  v-if="team.id === currentTeamId"
                  type="button" variant="outline" size="sm"
                  class="text-green-600"
                  @click="scores[team.id] = fullPlusBonusPoints!"
                >
                  Full+Bonus
                </Button>
                <Button
                  v-if="team.id !== currentTeamId"
                  type="button" variant="outline" size="sm"
                  class="text-amber-400"
                  @click="scores[team.id] = halfPoints!"
                >
                  Half
                </Button>
                <Button
                  v-if="team.id !== currentTeamId"
                  type="button" variant="outline" size="sm"
                  class="text-amber-500"
                  @click="scores[team.id] = halfPlusBonusPoints!"
                >
                  Half+Bonus
                </Button>
                <Button
                  type="button" variant="outline" size="sm"
                  class="text-yellow-500"
                  @click="scores[team.id] = settings.partialPoints"
                >
                  Bonus
                </Button>
              </template>
              <template v-else-if="standardPoints !== undefined">
                <Button
                  type="button" variant="outline" size="sm"
                  class="text-green-500"
                  @click="scores[team.id] = standardPoints!"
                >
                  Full
                </Button>
                <Button
                  type="button" variant="outline" size="sm"
                  class="text-green-600"
                  @click="scores[team.id] = standardFullPlusBonusPoints!"
                >
                  Full+Bonus
                </Button>
                <Button
                  type="button" variant="outline" size="sm"
                  class="text-yellow-500"
                  @click="scores[team.id] = settings.partialPoints"
                >
                  Bonus
                </Button>
              </template>
            </div>
          </div>
        </div>

        <Button
          type="button"
          @click="handleNextRound"
        >
          Next round
        </Button>
      </div>
    </div>
  </div>
</template>
