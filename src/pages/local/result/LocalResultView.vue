<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import GameResultTabs from '@/components/gameResult/GameResultTabs.vue'
import { Button } from '@/components/ui/button'
import { useRouteGame } from '@/pages/local/composables/useRouteGame'
import { useCurrentGameStore, useLocalGameStore, useTeamsStore } from '@/pages/local/stores'

const router = useRouter()
const currentGameStore = useCurrentGameStore()
const localGameStore = useLocalGameStore()
const teamsStore = useTeamsStore()
const { loadRouteGame } = useRouteGame()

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

    <GameResultTabs :teams="teams" :rounds="currentGameStore.game.rounds" :playlists="localGameStore.selectedPlaylists" />

    <div class="flex justify-center gap-3">
      <Button @click="router.push({ name: 'localSetup' })">
        New game
      </Button>
      <Button variant="outline" @click="router.push({ name: 'home' })">
        Back to menu
      </Button>
    </div>
  </div>
</template>
