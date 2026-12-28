<script setup lang="ts">
import { computed } from 'vue'
import { useRoomStore } from '@/stores'
import GameStandings from './components/GameStandings.vue'
import RoomGame from './components/RoomGame.vue'
import RoomLobby from './components/RoomLobby.vue'

const roomStore = useRoomStore()
const game = computed(() => roomStore.room?.game)
</script>

<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4">
    <RoomGame v-if="game && !roomStore.isLobby" :game="game" />
    <template v-else>
      <section v-if="game?.standings" class="flex flex-col gap-3 border-b pb-6">
        <h1 class="text-center text-2xl font-bold">
          Game finished
        </h1>
        <GameStandings :standings="game.standings" />
      </section>
      <RoomLobby />
    </template>
  </div>
</template>
