<script setup lang="ts">
import type { PlayerScore } from './types'
import { computed } from 'vue'
import TeamScoreItem from '@/components/TeamScoreItem.vue'
import GuessDisplay from './GuessDisplay.vue'

const props = defineProps<{
  animation?: false | { duration: string }
  playerResult: PlayerScore & { width: number }
  isSelf: boolean
  displayGuessLevel?: boolean
}>()

const guess = computed(() => props.playerResult.roundResults.at(-1)!.guess)
const guessLevel = computed(() => props.playerResult.roundResults.at(-1)!.guessLevel)
</script>

<template>
  <TeamScoreItem
    :name="playerResult.nickname"
    :score="playerResult.score"
    :width="playerResult.width"
    :guess-level="guessLevel"
    :display-guess-level="displayGuessLevel"
    :highlighted="isSelf"
    :animation="animation"
  >
    <div
      v-if="displayGuessLevel && guessLevel !== 'full' && guess !== ''" class="
        text-sm text-nowrap
      "
    >
      <span>Guess: </span>
      <GuessDisplay :guess="guess" />
    </div>
  </TeamScoreItem>
</template>
