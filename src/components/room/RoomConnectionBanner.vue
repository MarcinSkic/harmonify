<script setup lang="ts">
import { computed } from 'vue'
import { useRoomStore } from '@/stores'

const roomStore = useRoomStore()

const message = computed(() => {
  if (roomStore.status === 'reconnecting')
    return 'Reconnecting…'
  if (roomStore.status === 'openedElsewhere')
    return 'This room is open in another tab. Reload the page to use it here.'
  if (roomStore.role === 'player' && roomStore.room?.hostConnected === false)
    return 'The host is disconnected. The room is waiting for them to come back.'
  return ''
})
</script>

<template>
  <!-- Always in the page, because screen readers announce only what changes inside a known status. -->
  <div role="status">
    <p v-if="message" class="bg-muted px-4 py-2 text-center text-sm">
      {{ message }}
    </p>
  </div>
</template>
