<script setup lang="ts">
import type { LocalGameSettings, LocalGameTeam } from '@/db/schemas'
import type { LocalGuessLevel } from '@/engine'
import type { RoundTrack } from '@/pages/game/stores/navidromeTrack'
import type { Answer } from '@/types'
import { computed, reactive } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import TrackDisplayWithCover from '@/components/trackDisplay/TrackDisplayWithCover.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'
import { useCoverArt } from '@/composables/useCoverArt'
import { useLinkPreview } from '@/composables/useLinkPreview'
import { takeoverPoints } from '@/engine'

const props = defineProps<{
  track: RoundTrack
  teams: LocalGameTeam[]
  currentTeamId: string | undefined
  takeoverTeamId?: string
  category?: { displayName: string, points?: number }
  trackCategories?: { displayName: string }[]
  settings: LocalGameSettings
  /** What the players sent from their devices, in the order it came. Only in a room. */
  roomAnswers?: Answer[]
}>()

const emit = defineEmits<{
  submit: [scores: Map<string, number>, answers: Map<string, LocalGuessLevel>]
}>()

const roomAnswerByTeam = computed(() =>
  new Map(props.roomAnswers?.map((answer, index) => [
    answer.teamId,
    { ...answer, place: index + 1 },
  ])),
)

const highlightedTeamId = computed(() => props.takeoverTeamId ?? props.currentTeamId)

/** A button that fills a team's score in and says what its answer was. */
interface ScoreShortcut {
  label: string
  points: number
  answer: LocalGuessLevel
  class: string
}

function shortcutsFor(teamId: string): ScoreShortcut[] {
  const { gameMode, standardPoints, partialPoints, outOfTurnPercent } = props.settings
  const bonus: ScoreShortcut = {
    label: 'Bonus',
    points: partialPoints,
    answer: 'artist',
    class: 'text-yellow-500',
  }
  const roundPoints = props.category?.points ?? (gameMode === 'random'
    ? standardPoints
    : undefined)

  if (roundPoints === undefined)
    return []

  if (props.category?.points !== undefined && teamId !== props.currentTeamId) {
    const points = takeoverPoints(roundPoints, outOfTurnPercent)
    const label = outOfTurnPercent === undefined
      ? 'Half'
      : `${outOfTurnPercent}%`
    return [
      {
        label,
        points,
        answer: 'takeover',
        class: 'text-amber-400',
      },
      {
        label: `${label}+Bonus`,
        points: points + partialPoints,
        answer: 'takeover',
        class: 'text-amber-500',
      },
      bonus,
    ]
  }

  return [
    {
      label: 'Full',
      points: roundPoints,
      answer: 'full',
      class: 'text-green-500',
    },
    {
      label: 'Full+Bonus',
      points: roundPoints + partialPoints,
      answer: 'full',
      class: 'text-green-600',
    },
    bonus,
  ]
}

const { blobUrl: previewImageUrl } = useLinkPreview(computed(() => props.track.previewImageUrl))
const { coverUrl, handleCoverError } = useCoverArt(() => props.track.coverArt)
const showAlbumAsBig = computed(() => !previewImageUrl.value && !!coverUrl.value)

const scores = reactive<Record<string, number>>(
  Object.fromEntries(props.teams.map(t => [t.id, 0])),
)

/** The label of the shortcut last pressed for a team. Correcting the points keeps it, zeroing them does not. */
const pressedShortcuts = reactive<Record<string, string>>({})

function pressShortcut(teamId: string, { label, points }: ScoreShortcut) {
  setScore(teamId, points)
  if (points !== 0)
    pressedShortcuts[teamId] = label
}

function setScore(teamId: string, points: number) {
  scores[teamId] = points
  if (points === 0)
    delete pressedShortcuts[teamId]
}

function buildAnswersMap(): Map<string, LocalGuessLevel> {
  const answers = new Map<string, LocalGuessLevel>()
  for (const { id } of props.teams) {
    const pressed = shortcutsFor(id).find(({ label }) => label === pressedShortcuts[id])
    if (pressed)
      answers.set(id, pressed.answer)
  }
  return answers
}

function handleNextRound() {
  emit('submit', new Map(Object.entries(scores)), buildAnswersMap())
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
            <div
              v-if="roomAnswerByTeam.get(team.id)"
              :data-testid="`team-answer-${team.name}`"
              class="w-60 text-center text-sm wrap-anywhere"
            >
              <!-- Long answers scroll, because taller teams would push the points under the cover. -->
              <p class="max-h-12 overflow-y-auto">
                <span class="text-muted-foreground">{{ roomAnswerByTeam.get(team.id)!.place }}.</span>
                {{ roomAnswerByTeam.get(team.id)!.text }}
              </p>
              <p class="text-xs text-muted-foreground">
                {{ roomAnswerByTeam.get(team.id)!.nickname }}
              </p>
            </div>
            <NumberField
              :model-value="scores[team.id]"
              class="flex items-stretch gap-0"
              @update:model-value="setScore(team.id, $event ?? 0)"
            >
              <NumberFieldContent>
                <NumberFieldDecrement />
                <NumberFieldInput :data-testid="`team-score-${team.name}`" />
                <NumberFieldIncrement />
              </NumberFieldContent>
            </NumberField>
            <div class="flex flex-wrap justify-center gap-1">
              <Button
                v-for="shortcut in shortcutsFor(team.id)"
                :key="shortcut.label"
                type="button" variant="outline" size="sm"
                class="
                  aria-pressed:border-current aria-pressed:ring-1
                  aria-pressed:ring-current
                "
                :class="shortcut.class"
                :aria-pressed="pressedShortcuts[team.id] === shortcut.label"
                @click="pressShortcut(team.id, shortcut)"
              >
                {{ shortcut.label }}
              </Button>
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
