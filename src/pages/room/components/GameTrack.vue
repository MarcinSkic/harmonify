<script setup lang="ts">
import type { GameState } from '@/types'
import { ImageOff } from '@lucide/vue'
import { ref, watch } from 'vue'

const props = defineProps<{
  track: NonNullable<GameState['track']>
}>()

const hasCoverFailed = ref(false)
watch(() => props.track.coverUrl, () => {
  hasCoverFailed.value = false
})
</script>

<template>
  <div class="flex flex-col items-center gap-3 text-center">
    <img
      v-if="track.coverUrl && !hasCoverFailed"
      :src="track.coverUrl"
      alt="Album cover"
      class="size-48 rounded-md object-cover"
      @error="hasCoverFailed = true"
    >
    <div v-else class="
      flex size-48 items-center justify-center rounded-md bg-muted
    "
    >
      <ImageOff class="size-12 text-muted-foreground" />
    </div>
    <div class="flex max-w-full flex-col gap-1 wrap-anywhere">
      <p class="text-xl font-semibold">
        {{ track.title }}
      </p>
      <p v-if="track.artist" class="text-muted-foreground">
        {{ track.artist }}
      </p>
      <p v-if="track.album" class="text-sm text-muted-foreground">
        {{ track.album }}
      </p>
    </div>
  </div>
</template>
