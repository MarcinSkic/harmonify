<script setup lang="ts">
import type { PlayerScore } from './types'
import { useTimeout } from '@vueuse/core'
import { computed } from 'vue'
import { useSettingsStore } from '@/stores'
import PlayerResult from './PlayerResult.vue'

const props = defineProps<{
  /** From the best score to the worst, like `previousPlayers`. */
  players: PlayerScore[]
  /** The scores before this round, empty in the first one. */
  previousPlayers: PlayerScore[]
  selfGuid: string
  /**
   * Value in px
   */
  pointsBarMaxWidth: number
}>()

const settingsStore = useSettingsStore()

const showCurrentScore = useTimeout(1000)
const playerResults = computed(() => {
  const results = showCurrentScore.value || !settingsStore.playAnimations
    ? props.players
    : props.previousPlayers

  const bestScore: number = results[0]?.score ?? 0

  return results.map((r) => {
    const width = bestScore === 0
      ? 0
      : (r.score / bestScore) * props.pointsBarMaxWidth

    return { ...r, width }
  })
})
const isFirstRound = computed(() => props.previousPlayers.length === 0)
</script>

<template>
  <TransitionGroup name="results" tag="div" class="grid gap-4">
    <PlayerResult
      v-for="playerResult in playerResults"
      :key="playerResult.guid"
      :animation="isFirstRound && settingsStore.playAnimations && { duration: `1s` }"
      :player-result
      :is-self="playerResult.guid === selfGuid"
      :display-guess-level="showCurrentScore || !settingsStore.playAnimations"
    />
  </TransitionGroup>
</template>

<style scoped>
.results-move,
.results-enter-active,
.results-leave-active {
  transition: all 1s ease;
}

.results-enter-from,
.results-leave-to {
  opacity: 0;
  transform: translateY(30px);
}

.results-leave-active {
  position: absolute;
}
</style>
