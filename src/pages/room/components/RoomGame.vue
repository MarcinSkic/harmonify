<script setup lang="ts">
import type { GameState } from '@/types'
import { computed } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import RoomTeamList from '@/components/room/RoomTeamList.vue'
import { useRoomStore } from '@/stores'
import AnswerForm from './AnswerForm.vue'
import GameStandings from './GameStandings.vue'
import GameTrack from './GameTrack.vue'
import NicknameForm from './NicknameForm.vue'

const props = defineProps<{
  game: GameState
}>()

const PHASE_LABELS: Record<GameState['phase'], string> = {
  pickingCategory: 'Picking a category',
  playing: 'Listen and guess',
  scoring: 'The answer',
  leaderboard: 'Leaderboard',
  finished: 'Game finished',
}

const roomStore = useRoomStore()

const isViewer = computed(() => roomStore.self?.teamId === null)
const isOwnTurn = computed(() =>
  props.game.currentTeamId !== null && props.game.currentTeamId === roomStore.self?.teamId,
)
const turnTeamName = computed(() => roomStore.teamName(props.game.currentTeamId))
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col items-center gap-3 text-center">
      <p class="text-sm text-muted-foreground">
        Round {{ game.roundNumber }}<template v-if="game.maxRounds !== null">
          of {{ game.maxRounds }}
        </template>
      </p>
      <p
        v-if="turnTeamName"
        class="
          max-w-full rounded-lg border px-4 py-2 font-semibold wrap-anywhere
        "
        :class="isOwnTurn ? 'border-primary bg-primary text-primary-foreground' : `
          bg-card
        `"
      >
        {{ isOwnTurn ? 'Your team\'s turn' : `${turnTeamName}'s turn` }}
      </p>
      <p v-if="game.combination" class="
        flex max-w-full flex-wrap items-center justify-center gap-x-3 text-lg
        wrap-anywhere
      "
      >
        <span>{{ game.combination.name }}</span>
        <PointsDisplay v-if="game.combination.points !== null" :points="game.combination.points" />
      </p>
      <div role="status">
        <h1 class="text-2xl font-bold">
          {{ PHASE_LABELS[game.phase] }}
        </h1>
      </div>
    </header>

    <!-- Keyed by the round, so that each one starts with an empty field. -->
    <AnswerForm
      v-if="game.acceptsAnswers && game.phase === 'playing' && !isViewer"
      :key="`${game.gameId}-${game.roundNumber}`"
    />

    <GameTrack v-if="game.track" :track="game.track" />

    <template v-if="game.phase === 'leaderboard'">
      <GameStandings v-if="game.standings" :standings="game.standings" show-round-points />
      <p v-else class="text-center text-muted-foreground">
        The host keeps the scores hidden
      </p>
    </template>

    <section v-if="isViewer" class="flex flex-col gap-4 border-t pt-6">
      <h2 class="text-lg font-bold">
        Join a team to play
      </h2>
      <NicknameForm />
      <RoomTeamList />
    </section>
  </div>
</template>
