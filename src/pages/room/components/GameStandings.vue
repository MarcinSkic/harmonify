<script setup lang="ts">
import type { GameState } from '@/types'
import { computed } from 'vue'
import TeamScoreItem from '@/components/TeamScoreItem.vue'
import { useRoomStore } from '@/stores'

const props = defineProps<{
  standings: NonNullable<GameState['standings']>
  /** Also what each team got in the last round. */
  showRoundPoints?: boolean
}>()

const roomStore = useRoomStore()

/** Fits next to the icon and the score on the narrowest phone. */
const MAX_BAR_WIDTH = 180

const ranking = computed(() => {
  const sorted = [...props.standings].sort((a, b) => b.score - a.score)
  const bestScore = sorted[0]?.score ?? 0
  return sorted.map(standing => ({
    ...standing,
    name: roomStore.teamName(standing.teamId) ?? 'Removed team',
    width: bestScore > 0
      ? Math.max(0, standing.score / bestScore) * MAX_BAR_WIDTH
      : 0,
  }))
})
</script>

<template>
  <ol class="mx-auto flex max-w-full flex-col gap-3 wrap-anywhere">
    <li v-for="team in ranking" :key="team.teamId">
      <TeamScoreItem
        :name="team.name"
        :score="team.score"
        :width="team.width"
        :highlighted="team.teamId === roomStore.self?.teamId"
        large
        multiple-users
      >
        <p v-if="showRoundPoints" class="ml-16 text-sm text-muted-foreground">
          {{ team.roundPoints > 0 ? `+${team.roundPoints}` : team.roundPoints }} this round
        </p>
      </TeamScoreItem>
    </li>
  </ol>
</template>
