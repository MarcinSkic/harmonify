<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { requireNavidrome } from '@/lib/navidrome'
import { ROOM_CLOSE_MESSAGES } from '@/lib/room'
import { useRoomStore } from '@/stores'

const roomStore = useRoomStore()
const router = useRouter()

const isCreating = ref(false)
let hasLeft = false
onBeforeUnmount(() => {
  hasLeft = true
})

async function createRoom() {
  isCreating.value = true
  try {
    // Checked before the room exists, because its host cannot do anything without Navidrome.
    if (!await requireNavidrome() || hasLeft)
      return

    const result = await roomStore.create()
    if (result === 'joined') {
      await router.push({
        name: 'roomHostSetup',
        params: { id: roomStore.roomId! },
      })
    }
    else if (result !== 'superseded') {
      toast.error(ROOM_CLOSE_MESSAGES[result])
    }
  }
  finally {
    isCreating.value = false
  }
}
</script>

<template>
  <Button v-if="roomStore.hostedRoomId && !isCreating" as-child>
    <RouterLink :to="{ name: 'roomHostSetup', params: { id: roomStore.hostedRoomId } }">
      Return to room {{ roomStore.hostedRoomId }}
    </RouterLink>
  </Button>
  <Button v-else type="button" :disabled="isCreating" @click="createRoom">
    {{ isCreating ? 'Creating...' : 'Create room' }}
  </Button>
</template>
