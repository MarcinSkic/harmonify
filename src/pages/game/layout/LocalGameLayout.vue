<script setup lang="ts">
import { X } from '@lucide/vue'
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import PreviewPlayer from '@/components/playback/PreviewPlayer.vue'
import RoomCode from '@/components/room/RoomCode.vue'
import RoomConnectionBanner from '@/components/room/RoomConnectionBanner.vue'
import SettingsButton from '@/components/SettingsButton.vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useRoomPage } from '@/composables/useRoomPage'
import { useCurrentGameStore, useGameFlowStore, useTeamsStore } from '@/pages/game/stores'
import CloseRoomButton from './components/CloseRoomButton.vue'

const props = defineProps<{
  /** Around the setup of a game in a room, for its host. */
  inRoom?: boolean
}>()

const route = useRoute()
const router = useRouter()
const currentGameStore = useCurrentGameStore()
const gameFlowStore = useGameFlowStore()
const teamsStore = useTeamsStore()
const isDialogOpen = ref(false)

// Once the round's combination is picked ("80s · ? · Unpopular"), until its scores are in.
const roundCategoryName = computed(() => {
  const phase = currentGameStore.game?.roundPhase
  return phase === 'playing' || phase === 'scoring'
    ? gameFlowStore.currentCategoryInfo?.displayName
    : undefined
})

if (props.inRoom)
  useRoomPage('host')

onBeforeRouteLeave(() => {
  gameFlowStore.clearGame()
})

function handleQuit() {
  if (router.currentRoute.value.name === 'gameSetup' || router.currentRoute.value.name === 'gameResult')
    router.push({ name: 'home' })
  else
    isDialogOpen.value = true
}

/** `false` when the player has left the game before it was saved, and is not to be taken anywhere. */
async function finishAndCloseDialog(): Promise<boolean> {
  const id = currentGameStore.game?.id
  await gameFlowStore.finishGame()
  isDialogOpen.value = false
  return currentGameStore.game?.id === id
}

async function handleFinishEarly() {
  const id = router.currentRoute.value.params.id as string
  if (!await finishAndCloseDialog())
    return
  router.push({
    name: 'gameResult',
    params: { id },
  })
}

function handleSuspend() {
  isDialogOpen.value = false
  router.push({ name: 'home' })
}

async function handleQuitAndFinish() {
  if (await finishAndCloseDialog())
    router.push({ name: 'home' })
}
</script>

<template>
  <div class="
    grid h-screen min-h-screen grid-rows-[minmax(0,auto)_minmax(0,1fr)]
    place-content-stretch
  "
  >
    <div class="
      z-20 grid grid-cols-[minmax(auto,1200px)] justify-center border-b
    "
    >
      <div class="flex items-center justify-start p-1">
        <RoomCode v-if="inRoom" class="mr-auto" />
        <span v-else-if="currentGameStore.game?.status === 'playing'" class="
          mr-auto flex min-w-0 gap-3 px-2 text-sm font-medium
        "
        ><span>
           Round {{ currentGameStore.game.currentRound }}
         </span>
          <span>|</span>
          <span>{{ teamsStore.currentTeam?.name }}'s turn</span>
          <template v-if="roundCategoryName">
            <span>|</span>
            <span class="min-w-0 truncate">{{ roundCategoryName }}</span>
          </template>
        </span>
        <span v-else class="mr-auto px-2 text-sm font-medium">
          Local Game
        </span>
        <SettingsButton />
        <CloseRoomButton v-if="inRoom" />
        <Button v-else variant="ghost" size="icon" @click="handleQuit">
          <X />
        </Button>
      </div>
      <RoomConnectionBanner v-if="inRoom" />
    </div>
    <!-- Keyed by the game: its views read the id once, so each game needs views of its own. -->
    <RouterView :key="route.params.id?.toString()" class="relative" />
    <PreviewPlayer />
  </div>

  <Dialog v-model:open="isDialogOpen">
    <DialogContent class="max-w-96">
      <DialogHeader>
        <DialogTitle>Quit the game</DialogTitle>
        <DialogDescription>What do you want to do with this game?</DialogDescription>
      </DialogHeader>
      <DialogFooter class="
        flex-col gap-2
        sm:flex-col
      "
      >
        <Button class="w-full" @click="handleFinishEarly">
          Finish early
        </Button>
        <Button class="w-full" variant="outline" @click="handleSuspend">
          Pause game
        </Button>
        <div class="flex gap-2">
          <Button class="flex-1" variant="destructive" @click="handleQuitAndFinish">
            Quit
          </Button>
          <DialogClose as-child>
            <Button class="flex-1" variant="outline">
              Cancel
            </Button>
          </DialogClose>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
