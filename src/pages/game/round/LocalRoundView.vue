<script setup lang="ts">
import type { LocalGuessLevel } from '@/engine'
import { Shuffle } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AudioVisualizer from '@/components/playback/AudioVisualizer.vue'
import BaseDisplay from '@/components/trackDisplay/BaseDisplay.vue'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils.ts'
import { useGamePages } from '@/pages/game/composables/useGamePages'
import { useRoomGame } from '@/pages/game/composables/useRoomGame'
import { useRouteGame } from '@/pages/game/composables/useRouteGame'
import { useCategoryPickerStore, useCurrentGameStore, useGameFlowStore, useTeamsStore } from '@/pages/game/stores'
import { useMusicPlayerStore, useSettingsStore } from '@/stores'
import CategoryPicker from './components/CategoryPicker.vue'
import Leaderboard from './components/Leaderboard.vue'
import LocalPlaybackControls from './components/LocalPlaybackControls.vue'
import RoomAnswers from './components/RoomAnswers.vue'
import ScoringForm from './components/ScoringForm.vue'
import ShowPlayingIdButton from './components/ShowPlayingIdButton.vue'
import TakeOverModal from './components/TakeOverModal.vue'

const props = defineProps<{
  /** For the host of a room, whose players see the game on their devices. */
  inRoom?: boolean
}>()

const router = useRouter()
const pages = useGamePages(props.inRoom)
const currentGameStore = useCurrentGameStore()
const gameFlowStore = useGameFlowStore()
const teamsStore = useTeamsStore()
const categoryPickerStore = useCategoryPickerStore()
const musicPlayerStore = useMusicPlayerStore()
const settingsStore = useSettingsStore()
const { loadRouteGame } = useRouteGame(props.inRoom)
const roomGame = props.inRoom
  ? useRoomGame()
  : undefined
const { addTeam } = roomGame ?? teamsStore
const roomAnswers = computed(() => roomGame?.answers.value)

const game = computed(() => currentGameStore.game)
const track = computed(() => gameFlowStore.currentTrack)
/** Not when everyone answers at once from their devices. Without the room nobody does. */
const canTakeOver = computed(() => !(props.inRoom && game.value?.settings.answersOnDevices))

const hasStartedPlaying = ref(false)
const randomStartMs = ref(0)
const takeOverOpen = ref(false)

const useRandomStart = computed(() => {
  const s = game.value?.settings
  return s?.trackStartMode === 'random'
})

const effectivePlaybackRange = computed(() => {
  const range = track.value?.playbackRange
  if (!range || game.value?.settings.overridePlaybackRange)
    return null
  return range
})

watch(track, () => {
  hasStartedPlaying.value = false
})

watch(track, (t) => {
  if (!t || !useRandomStart.value) {
    randomStartMs.value = 0
    return
  }
  const settings = game.value!.settings
  const durationMs = effectivePlaybackRange.value
    ? effectivePlaybackRange.value.endMs - effectivePlaybackRange.value.startMs
    : t.durationMs
  const [minPct, maxPct] = settings.randomStartRange
  const safeMaxMs = Math.max(0, durationMs - settings.trackDuration * 1000)
  const minMs = Math.min((minPct / 100) * durationMs, safeMaxMs)
  const maxMs = Math.min((maxPct / 100) * durationMs, safeMaxMs)
  randomStartMs.value = minMs >= maxMs
    ? minMs
    : Math.floor(Math.random() * (maxMs - minMs) + minMs)
}, { immediate: true })

const musicPlayData = computed(() => {
  if (!track.value?.audioUrl)
    return null

  const range = effectivePlaybackRange.value
  const startMs = range ? range.startMs : randomStartMs.value

  return {
    uri: track.value.audioUrl,
    trackStart_ms: startMs,
  }
})

const effectiveDuration = computed(() => {
  const range = effectivePlaybackRange.value
  if (range)
    return (range.endMs - range.startMs) / 1000
  return game.value?.settings.trackDuration ?? 30
})

onMounted(async () => {
  if (await loadRouteGame())
    await musicPlayerStore.turnOn()
})

async function handleShowAnswer() {
  await gameFlowStore.showAnswer()
}

async function handleTakeOverShowAnswer(winnerTeamId?: string) {
  takeOverOpen.value = false
  if (winnerTeamId)
    await teamsStore.setTakeoverTeam(winnerTeamId)
  await handleShowAnswer()
}

// The picker emits `select` and then `play` in one go for a single-dimension contest, so the selection
// is already in place by the time `play` deals a track.
function handleSelectCategory(dimensionId: string, categoryId: string | null) {
  categoryPickerStore.selectInDimension(dimensionId, categoryId)
}

async function handlePlayCombination() {
  await gameFlowStore.pickCombination()
}

async function handleSelectTeam(teamId: string) {
  await teamsStore.setCurrentTeam(teamId)
}

async function handleToggleTeamDisabled(teamId: string) {
  await teamsStore.toggleTeamDisabled(teamId)
}

async function handleSubmitScores(scores: Map<string, number>, answers: Map<string, LocalGuessLevel>) {
  await gameFlowStore.submitScores(scores, answers)

  if (settingsStore.hideScores) {
    await gameFlowStore.nextRound()
    if (currentGameStore.game?.status === 'finished')
      router.push(pages.result(currentGameStore.game.id))
    return
  }

  await gameFlowStore.showLeaderboard()
}

async function handleAddTeam(name: string) {
  await addTeam(name)
}

async function handleContinueFromLeaderboard() {
  await gameFlowStore.nextRound()
  if (currentGameStore.game?.status === 'finished')
    router.push(pages.result(currentGameStore.game.id))
}
</script>

<template>
  <div
    v-if="game"
    :class="cn(`relative h-full`, game.roundPhase === 'playing' ? `
      grid grid-rows-[1fr_15vh]
    ` : `grid grid-rows-[1fr]`)"
  >
    <!-- Picking category phase — fills row height so CategoryPicker can scroll internally -->
    <div
      v-if="game.roundPhase === 'pickingCategory'"
      class="
        flex min-h-0 flex-col items-center overflow-hidden p-4
        lg:p-6
      "
    >
      <CategoryPicker
        class="min-h-0 flex-1"
        :dimensions="categoryPickerStore.pickerDimensions"
        :selection-points="categoryPickerStore.selectionPoints"
        :selection-block-reason="categoryPickerStore.selectionBlockReason"
        :teams="game.teams"
        :current-team-id="game.currentTeamId"
        @select="handleSelectCategory"
        @play="handlePlayCombination"
        @select-team="handleSelectTeam"
        @toggle-team-disabled="handleToggleTeamDisabled"
        @add-team="handleAddTeam"
      />
    </div>

    <div
      v-else
      class="
        grid place-content-center place-items-center gap-y-6 self-start p-4
        md:mt-4 md:place-self-center md:p-0
        lg:gap-y-8
      "
    >
      <!-- Playing phase -->
      <template v-if="game.roundPhase === 'playing' && track">
        <LocalPlaybackControls
          v-if="musicPlayData"
          class="-mr-14"
          :track-duration="effectiveDuration"
          :music-play-data="musicPlayData"
          @started="hasStartedPlaying = true"
        />

        <div
          v-if="game.settings.hostSeesAnswer" class="
            mt-4 rounded-lg border border-dashed p-4 opacity-60
          "
        >
          <p class="mb-1 text-xs text-muted-foreground">
            Answer (host only)
          </p>
          <BaseDisplay
            :title="track.name"
            :author="track.artists.join(', ')"
            :album="track.albumName"
            stacked
          />
        </div>

        <div class="mt-4 flex items-center gap-4">
          <Button type="button" size="lg" :disabled="!!musicPlayData && !hasStartedPlaying" @click="handleShowAnswer">
            Show answer
          </Button>
          <Button
            v-if="canTakeOver"
            type="button"
            size="lg"
            :disabled="!!musicPlayData && !hasStartedPlaying"
            @click="takeOverOpen = true"
          >
            <Shuffle class="size-4" />
            Take over
          </Button>
        </div>

        <!-- Beside the controls where there is room, so that they do not move when an answer comes. -->
        <RoomAnswers
          v-if="roomAnswers?.length"
          class="
            md:absolute md:top-4 md:left-4 md:max-h-[calc(100%-2rem)] md:w-48
            md:overflow-y-auto
            lg:w-72
          "
          :answers="roomAnswers"
          :teams="game.teams"
          :show-text="game.settings.hostSeesAnswer"
        />
      </template>

      <!-- Scoring phase -->
      <template v-else-if="game.roundPhase === 'scoring' && track">
        <ScoringForm
          :track="track"
          :teams="game.teams"
          :current-team-id="game.currentTeamId"
          :takeover-team-id="game.takeoverTeamId"
          :category="gameFlowStore.currentCategoryInfo"
          :track-categories="gameFlowStore.currentTrackMatchingCategories"
          :settings="game.settings"
          :room-answers="roomAnswers"
          @submit="handleSubmitScores"
        />
      </template>

      <!-- Leaderboard phase -->
      <template v-else-if="game.roundPhase === 'leaderboard'">
        <Leaderboard
          :teams="teamsStore.sortedTeams"
          :previous-teams="gameFlowStore.previousTeams"
          :duration="game.settings.breakDurationBetweenRounds"
          @continue="handleContinueFromLeaderboard"
          @add-team="handleAddTeam"
        />
      </template>
    </div>
    <AudioVisualizer v-if="game.roundPhase === 'playing'" />

    <ShowPlayingIdButton v-if="game.roundPhase === 'playing'" :track-id="gameFlowStore.currentTrack?.id" />
    <TakeOverModal
      v-if="canTakeOver"
      v-model:open="takeOverOpen"
      :teams="game.teams"
      :current-team-id="game.currentTeamId"
      @show-answer="handleTakeOverShowAnswer"
    />
  </div>
</template>
