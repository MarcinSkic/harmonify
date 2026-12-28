<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { PinInput, PinInputGroup, PinInputInput } from '@/components/ui/pin-input'
import { ROOM_CLOSE_MESSAGES, roomRouteOf } from '@/lib/room'
import { useRoomStore } from '@/stores'

const roomStore = useRoomStore()
const router = useRouter()

const roomId = ref<string[]>([])
const error = ref('')
const isJoining = ref(false)

async function joinRoom() {
  // Filling the last box in submits, and so does the button.
  if (isJoining.value)
    return

  isJoining.value = true
  error.value = ''
  try {
    const id = roomId.value.join('')
    const result = await roomStore.enter(id)
    if (result === 'joined') {
      await router.push({
        name: roomRouteOf(roomStore.role),
        params: { id },
      })
    }
    else if (result !== 'superseded') {
      error.value = ROOM_CLOSE_MESSAGES[result]
    }
  }
  finally {
    isJoining.value = false
  }
}
</script>

<template>
  <form class="flex flex-col items-center gap-2" @submit.prevent="joinRoom">
    <p v-if="error" role="alert" class="text-sm text-destructive">
      {{ error }}
    </p>
    <div class="flex items-center gap-2">
      <PinInput
        id="room-id"
        v-model="roomId"
        placeholder="○"
        @update:model-value="error = ''"
        @complete="joinRoom"
      >
        <PinInputGroup>
          <PinInputInput v-for="(id, index) in 4" :key="id" :index="index" required />
        </PinInputGroup>
      </PinInput>
      <Button size="sm" type="submit" :disabled="isJoining">
        Join
      </Button>
    </div>
  </form>
</template>
