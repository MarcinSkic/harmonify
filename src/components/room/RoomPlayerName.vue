<script setup lang="ts">
import type { RoomPlayer } from '@/types'
import { CircleUserRound } from '@lucide/vue'
import { useRoomStore } from '@/stores'

defineProps<{
  player: RoomPlayer
}>()

const roomStore = useRoomStore()
</script>

<template>
  <li
    class="flex min-w-0 items-center gap-2 text-sm"
    :class="{ 'text-muted-foreground': !player.connected }"
  >
    <CircleUserRound
      class="size-5 shrink-0"
      :class="{ 'text-primary': player.id === roomStore.playerId }"
    />
    <span class="truncate">{{ player.nickname }}</span>
    <span v-if="player.id === roomStore.playerId" class="shrink-0">(you)</span>
    <span v-if="!player.connected" class="shrink-0">(away)</span>
  </li>
</template>
