<script setup lang="ts">
import { useWindowSize } from '@vueuse/core'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PreviewPlayer from '@/components/playback/PreviewPlayer.vue'
import SettingsButton from '@/components/SettingsButton.vue'
import { Breakpoint } from '@/consts'
import { useGameDataStore } from '@/stores'
import PauseGameButton from './components/PauseGameButton.vue'
import PlayersSheet from './components/PlayersSheet.vue'
import QuitGameButton from './components/QuitGameButton.vue'
import RoomIdDisplay from './components/RoomIdDisplay.vue'

const gameDataStore = useGameDataStore()
const route = useRoute()
const { width: screenWidth } = useWindowSize()

const isDesktop = computed(() => screenWidth.value >= Breakpoint.LG)

const displayPauseButton = computed(() => gameDataStore.selfPlayer.isHost && (route.name === 'roomRound' || route.name === 'roomRoundResult'))
const displayPlayersButton = computed(() => !isDesktop.value && gameDataStore.selfPlayer.isHost && route.name === 'roomSetup')
</script>

<template>
  <div
    class="
      grid h-screen min-h-screen grid-rows-[minmax(0,auto)_minmax(0,1fr)]
      place-content-stretch
    "
  >
    <div
      class="z-20 grid grid-cols-[minmax(auto,1200px)] justify-center border-b"
    >
      <div class="flex items-center justify-start p-1">
        <RoomIdDisplay class="mr-auto" />
        <SettingsButton />
        <PlayersSheet v-if="displayPlayersButton" />
        <PauseGameButton v-if="displayPauseButton" />
        <QuitGameButton />
      </div>
    </div>
    <RouterView class="relative" />
    <PreviewPlayer />
  </div>
</template>
