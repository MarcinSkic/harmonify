<script setup lang="ts">
import type { FieldMinDistance } from '@/engine'
import type { GameSetup } from '@/pages/game/stores/newGame'
import type { NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { useWindowSize } from '@vueuse/core'
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Breakpoint } from '@/consts'
import { useMusicPlayerStore, useRoomStore } from '@/stores'
import GameSettingsForm from './components/GameSettingsForm.vue'
import NavidromeGameSourcePicker from './components/NavidromeGameSourcePicker.vue'
import RoomTeamPanel from './components/RoomTeamPanel.vue'
import TeamManager from './components/TeamManager.vue'
import { useGamePool } from './useGamePool'
import { useGameStart } from './useGameStart'
import { useSetupSettings } from './useSetupSettings'

const props = defineProps<{
  /** For the host of a room: the teams are those of the room. */
  inRoom?: boolean
}>()

const musicPlayerStore = useMusicPlayerStore()
const roomStore = useRoomStore()
const { width: screenWidth } = useWindowSize()

const isDesktop = computed(() => screenWidth.value >= Breakpoint.LG)

const { isLoading, startGame } = useGameStart(props.inRoom)

const teams = ref([
  { name: '' },
])
const gameTeams = computed<GameSetup['teams']>(() => props.inRoom
  ? (roomStore.room?.teams ?? [])
  : teams.value.map(team => ({
      name: team.name.trim(),
    })),
)
const {
  contestId,
  selectedContest,
  settings,
  changedSettings,
  change,
  changeHostSettings,
  resetToContest,
} = useSetupSettings(props.inRoom)

const selectedSources = ref<NavidromeGameSourceRef[]>([])

const {
  tagsError,
  poolUnavailable,
  poolPending,
  poolBeforeLimits,
  isCategoryMode,
  limitedPool,
  totalTracks,
  previewCoverage,
  selectedDimensions,
  hasSelectedCategories,
  coverageReport,
} = useGamePool(selectedSources, settings, selectedContest)

// Gated on the mode like the limitations in `useGamePool`, and only handed to the game being created:
// unlike them, spacing rules do not trim the pool, they only reorder how it is dealt, so nothing shown
// on this screen depends on them.
const activeMinDistances = computed<FieldMinDistance[]>(() =>
  isCategoryMode.value
    ? (selectedContest.value?.minDistances ?? [])
    : [],
)

// A round needs a pick in every dimension, so one empty dimension alone makes the contest unplayable —
// named separately so the host knows to fill it rather than to look for missing tracks.
const hasEmptyDimension = computed(() =>
  selectedDimensions.value.some(dimension => dimension.categories.length === 0),
)

const hasSourcesSelected = computed(() => selectedSources.value.length > 0)
const hasValidTeams = computed(() =>
  gameTeams.value.length >= 1 && gameTeams.value.every(team => team.name !== ''),
)
// A round needs one category in every dimension, so a contest is playable only when some track spans
// all of them — not merely when some category has tracks.
const hasPlayableCategories = computed(() =>
  (coverageReport.value?.playable ?? 0) > 0,
)

const canStart = computed(() =>
  musicPlayerStore.ready
  && hasSourcesSelected.value
  && hasValidTeams.value
  && !isLoading.value
  && !poolPending.value
  && (!isCategoryMode.value || hasPlayableCategories.value),
)

const startButtonText = computed(() => {
  if (!musicPlayerStore.ready)
    return 'Connecting...'
  if (!hasSourcesSelected.value)
    return 'Select an album or playlist'
  if (poolPending.value)
    return 'Loading pool…'
  if (!hasValidTeams.value)
    return props.inRoom ? 'Add a team' : 'Fill in team names'
  if (isCategoryMode.value && !hasSelectedCategories.value)
    return 'Select a contest'
  if (isCategoryMode.value && hasEmptyDimension.value)
    return 'Every dimension needs a category'
  if (isCategoryMode.value && !hasPlayableCategories.value)
    return 'No tracks match these categories'
  if (isLoading.value)
    return 'Loading...'
  return 'Play!'
})

async function handleGameStart() {
  if (!canStart.value)
    return

  // Snapshot before the await below: `limitedPool` can still change while the player is being turned on
  // (e.g. the contests liveQuery ticks and re-shuffles the cut), and what gets played must be
  // exactly what "Play!" showed at click time.
  const gamePool = limitedPool.value
  // A copy, because the store makes what it is given its own reactive state.
  const gameSettings = structuredClone(settings.value)
  const gameDimensions = selectedDimensions.value
  // Without a contest only random mode can start (category mode is gated on the report), which ignores it.
  const gameBasePoints = selectedContest.value?.basePoints ?? 10

  await startGame(() => ({
    // Copies, because the teams of the room are the snapshot of the store.
    teams: gameTeams.value.map(({ id, name }) => ({ id, name })),
    roomId: props.inRoom
      ? roomStore.roomId ?? undefined
      : undefined,
    settings: gameSettings,
    sources: selectedSources.value,
    dimensions: gameDimensions,
    basePoints: gameBasePoints,
    pool: gamePool,
    minDistances: activeMinDistances.value,
  }))
}
</script>

<template>
  <form
    class="
      grid h-[85vh] max-h-[85vh] w-[90vw] grid-rows-[1fr_auto] place-self-center
      lg:h-[80vh] lg:max-h-[80vh] lg:w-auto
      lg:grid-cols-[minmax(200px,400px)_minmax(200px,400px)_minmax(200px,300px)]
      lg:grid-rows-[minmax(0,1fr)_50px] lg:gap-5
    "
    @submit.prevent="handleGameStart"
  >
    <Tabs v-if="!isDesktop" class="flex h-full flex-col overflow-hidden" default-value="library">
      <TabsList class="w-full shrink-0">
        <TabsTrigger value="library" class="flex-1">
          Library
        </TabsTrigger>
        <TabsTrigger value="teams" class="flex-1">
          Teams
        </TabsTrigger>
        <TabsTrigger value="settings" class="flex-1">
          Settings
        </TabsTrigger>
      </TabsList>
      <TabsContent value="library" class="flex min-h-0 flex-1 flex-col">
        <NavidromeGameSourcePicker v-model:selected="selectedSources" />
      </TabsContent>
      <TabsContent value="teams" class="flex min-h-0 flex-1 flex-col">
        <RoomTeamPanel v-if="inRoom" />
        <TeamManager v-else v-model="teams" />
      </TabsContent>
      <TabsContent value="settings" class="
        flex min-h-0 flex-1 flex-col overflow-y-auto
      "
      >
        <GameSettingsForm
          v-model:contest-id="contestId"
          :settings="settings"
          :in-room="inRoom"
          :has-contest="selectedContest !== undefined"
          :changed-settings="changedSettings"
          :total-tracks="totalTracks"
          :pool-before-limits="poolBeforeLimits"
          :coverage-report="coverageReport"
          :tags-error="tagsError"
          :pool-unavailable="poolUnavailable"
          :preview-coverage="previewCoverage"
          @change="change"
          @change-host-settings="changeHostSettings"
          @reset-to-contest="resetToContest"
        />
      </TabsContent>
    </Tabs>
    <template v-else>
      <NavidromeGameSourcePicker v-model:selected="selectedSources" class="
        min-h-0
      "
      />
      <RoomTeamPanel v-if="inRoom" class="min-h-0" />
      <TeamManager v-else v-model="teams" class="min-h-0" />
      <GameSettingsForm
        v-model:contest-id="contestId"
        :settings="settings"
        :in-room="inRoom"
        :has-contest="selectedContest !== undefined"
        :changed-settings="changedSettings"
        :total-tracks="totalTracks"
        :pool-before-limits="poolBeforeLimits"
        :coverage-report="coverageReport"
        :tags-error="tagsError"
        :pool-unavailable="poolUnavailable"
        :preview-coverage="previewCoverage"
        class="min-h-0"
        @change="change"
        @change-host-settings="changeHostSettings"
        @reset-to-contest="resetToContest"
      />
    </template>
    <Button
      class="
        min-w-32 place-self-center
        lg:col-span-3
      "
      :disabled="!canStart"
      type="submit"
    >
      {{ startButtonText }}
    </Button>
  </form>
</template>
