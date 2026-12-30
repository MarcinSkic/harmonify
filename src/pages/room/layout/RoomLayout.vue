<script setup lang="ts">
import { X } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import RoomCode from '@/components/room/RoomCode.vue'
import RoomConnectionBanner from '@/components/room/RoomConnectionBanner.vue'
import { Button } from '@/components/ui/button'
import { useRoomPage } from '@/composables/useRoomPage'
import { useRoomStore } from '@/stores'

const router = useRouter()
const roomStore = useRoomStore()

useRoomPage('player')

function leaveRoom() {
  if (!roomStore.leave())
    toast.warning('You are not connected, so you stay on the list of players in the room.')
  router.push({ name: 'home' })
}
</script>

<template>
  <div class="flex h-dvh flex-col">
    <header class="border-b">
      <div class="mx-auto flex max-w-2xl items-center justify-between gap-2 p-1">
        <RoomCode />
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label="Leave the room"
          @click="leaveRoom"
        >
          <X />
        </Button>
      </div>
    </header>
    <RoomConnectionBanner />
    <main class="min-h-0 flex-1 overflow-y-auto">
      <RouterView />
    </main>
  </div>
</template>
