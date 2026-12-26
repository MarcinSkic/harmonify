<script setup lang="ts">
import type { GameResult } from '@/db/schemas'
import { ImageOff } from '@lucide/vue'
import { useCoverArt } from '@/pages/local/composables/useCoverArt'

const props = defineProps<{
  source: GameResult['selectedPlaylists'][number]
}>()

const { coverUrl, handleCoverError } = useCoverArt(() => props.source.coverArt, 300)
</script>

<template>
  <div class="flex flex-col items-center gap-1 text-center">
    <div class="aspect-square w-full overflow-hidden rounded-md">
      <img
        v-if="coverUrl"
        :src="coverUrl"
        :alt="source.name"
        class="size-full object-contain"
        @error="handleCoverError"
      >
      <div v-else class="grid size-full place-items-center bg-muted">
        <ImageOff class="size-8 text-muted-foreground" />
      </div>
    </div>
    <span class="text-sm font-semibold">{{ source.name }}</span>
  </div>
</template>
