<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import GameResultTabs from '@/components/gameResult/GameResultTabs.vue'
import { Button } from '@/components/ui/button'
import { useGamePages } from '@/pages/game/composables/useGamePages'
import { useRoomGame } from '@/pages/game/composables/useRoomGame'
import { useRouteGame } from '@/pages/game/composables/useRouteGame'
import { useCurrentGameStore, useGameFlowStore, useTeamsStore } from '@/pages/game/stores'

const props = defineProps<{
  /** For the host of a room, whose players see the result on their devices. */
  inRoom?: boolean
}>()

const router = useRouter()
const pages = useGamePages(props.inRoom)
const currentGameStore = useCurrentGameStore()
const gameFlowStore = useGameFlowStore()
const teamsStore = useTeamsStore()
const { loadRouteGame } = useRouteGame(props.inRoom)
if (props.inRoom)
  useRoomGame()

const teams = computed(() =>
  teamsStore.sortedTeams.map(t => ({ id: t.id, name: t.name, score: t.score })),
)

onMounted(loadRouteGame)
</script>

<template>
  <div
    v-if="currentGameStore.game"
    class="
      grid h-full grid-rows-[auto_1fr_auto] gap-8 p-4
      md:p-8
    "
  >
    <h1
      class="
        text-center text-3xl font-bold
        lg:text-5xl
      "
    >
      Game Finished
    </h1>

    <GameResultTabs :teams="teams" :rounds="currentGameStore.game.rounds" :playlists="gameFlowStore.selectedPlaylists" />

    <div class="flex justify-center gap-3">
      <Button @click="router.push(pages.setup())">
        New game
      </Button>
      <Button variant="outline" @click="router.push({ name: 'home' })">
        Back to menu
      </Button>
    </div>
  </div>
</template>
